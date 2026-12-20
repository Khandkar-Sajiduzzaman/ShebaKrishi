"""OR-Tools pickup-and-delivery route planner with haversine * 1.3 road distance.

Plans DeliveryRun and Stop records from placed Orders and their OrderAllocation -> Lot -> Hub
pickups, minimizing total route km while respecting van capacity and pickup-before-drop order.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

from ortools.constraint_solver import pywrapcp, routing_enums_pb2
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import AuditLog, Buyer, DeliveryRun, Hub, Lot, Order, OrderAllocation, Stop

EARTH_RADIUS_KM = 6371.0088
ROAD_FACTOR = 1.3
DEFAULT_VAN_CAPACITY_G = 1_000_000  # 1,000 kg


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two WGS84 points in km."""
    rlat1, rlng1, rlat2, rlng2 = map(math.radians, (lat1, lng1, lat2, lng2))
    dlat = rlat2 - rlat1
    dlng = rlng2 - rlng1
    a = math.sin(dlat / 2) ** 2 + math.cos(rlat1) * math.cos(rlat2) * math.sin(dlng / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def road_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Approximate road distance in km (straight-line haversine * 1.3 road factor)."""
    return haversine_km(lat1, lng1, lat2, lng2) * ROAD_FACTOR


@dataclass(frozen=True)
class PickupSpec:
    hub_id: str
    lat: float
    lng: float
    weight_g: int


@dataclass(frozen=True)
class OrderDeliverySpec:
    order_id: str
    buyer_id: str
    buyer_lat: float
    buyer_lng: float
    pickups: tuple[PickupSpec, ...]

    @property
    def total_weight_g(self) -> int:
        return sum(p.weight_g for p in self.pickups)


@dataclass(frozen=True)
class PlannedStop:
    seq: int
    kind: str  # pickup | drop
    lat: float
    lng: float
    hub_id: str | None = None
    order_id: str | None = None


@dataclass
class PlannedRun:
    stops: list[PlannedStop] = field(default_factory=list)
    order_ids: list[str] = field(default_factory=list)
    total_weight_g: int = 0
    planned_km: float = 0.0
    baseline_km: float = 0.0

    @property
    def saved_km(self) -> float:
        return max(0.0, self.baseline_km - self.planned_km)

    @property
    def saved_pct(self) -> float:
        if self.baseline_km <= 0:
            return 0.0
        return (self.baseline_km - self.planned_km) / self.baseline_km * 100.0


def compute_baseline_km(orders: list[OrderDeliverySpec]) -> float:
    """Distance of unpooled, separate hub-to-buyer trips for each (hub, order) pair."""
    total = 0.0
    for o in orders:
        for p in o.pickups:
            total += road_km(p.lat, p.lng, o.buyer_lat, o.buyer_lng)
    return round(total, 2)


def solve_routes(
    orders: list[OrderDeliverySpec],
    van_capacity_g: int = DEFAULT_VAN_CAPACITY_G,
) -> list[PlannedRun]:
    """Solve capacitated pickup-and-delivery routing using OR-Tools.

    Returns a list of PlannedRun objects, each respecting van_capacity_g and pickup-before-drop.
    """
    if not orders:
        return []
    if van_capacity_g <= 0:
        raise ValueError("van_capacity_g must be positive")
    for o in orders:
        if not o.pickups:
            raise ValueError(f"order {o.order_id} has no hub pickups")
        if o.total_weight_g > van_capacity_g:
            raise ValueError(f"order {o.order_id} weight {o.total_weight_g}g exceeds van_capacity_g {van_capacity_g}g")

    # Node 0 is a virtual open-route start/end depot (zero distance to/from any stop).
    nodes: list[dict] = [{"kind": "depot", "lat": 0.0, "lng": 0.0, "demand": 0, "hub_id": None, "order_id": None}]
    order_pickup_nodes: list[tuple[list[int], int]] = []

    for o in orders:
        p_indices = []
        for p in o.pickups:
            nodes.append({
                "kind": "pickup",
                "lat": p.lat,
                "lng": p.lng,
                "demand": p.weight_g,
                "hub_id": p.hub_id,
                "order_id": o.order_id,
            })
            p_indices.append(len(nodes) - 1)
        nodes.append({
            "kind": "drop",
            "lat": o.buyer_lat,
            "lng": o.buyer_lng,
            "demand": -o.total_weight_g,
            "hub_id": None,
            "order_id": o.order_id,
        })
        d_idx = len(nodes) - 1
        order_pickup_nodes.append((p_indices, d_idx))

    total_weight = sum(o.total_weight_g for o in orders)
    num_vehicles = max(1, math.ceil(total_weight / van_capacity_g) + len(orders))
    num_vehicles = min(num_vehicles, len(orders) + 2)

    # Distance matrix in meters (integers for OR-Tools).
    n_nodes = len(nodes)
    dist_m = [[0] * n_nodes for _ in range(n_nodes)]
    for i in range(1, n_nodes):
        for j in range(1, n_nodes):
            if i != j:
                km = road_km(nodes[i]["lat"], nodes[i]["lng"], nodes[j]["lat"], nodes[j]["lng"])
                dist_m[i][j] = int(round(km * 1000))

    manager = pywrapcp.RoutingIndexManager(n_nodes, num_vehicles, 0)
    routing = pywrapcp.RoutingModel(manager)

    def dist_cb(from_index: int, to_index: int) -> int:
        return dist_m[manager.IndexToNode(from_index)][manager.IndexToNode(to_index)]

    transit_idx = routing.RegisterTransitCallback(dist_cb)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_idx)
    # Small fixed cost per used vehicle encourages pooling onto fewer vans when capacity allows.
    routing.SetFixedCostOfAllVehicles(25_000)

    routing.AddDimension(transit_idx, 0, 10_000_000, True, "Distance")
    dist_dim = routing.GetDimensionOrDie("Distance")

    def demand_cb(from_index: int) -> int:
        return nodes[manager.IndexToNode(from_index)]["demand"]

    demand_idx = routing.RegisterUnaryTransitCallback(demand_cb)
    routing.AddDimensionWithVehicleCapacity(
        demand_idx, 0, [van_capacity_g] * num_vehicles, True, "Capacity"
    )

    solver = routing.solver()
    for p_indices, d_idx in order_pickup_nodes:
        d_r = manager.NodeToIndex(d_idx)
        for p_idx in p_indices:
            p_r = manager.NodeToIndex(p_idx)
            # All pickups for an order must ride on the same vehicle and precede its buyer drop.
            solver.Add(routing.VehicleVar(p_r) == routing.VehicleVar(d_r))
            solver.Add(dist_dim.CumulVar(p_r) <= dist_dim.CumulVar(d_r))

    search = pywrapcp.DefaultRoutingSearchParameters()
    search.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
    search.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GREEDY_DESCENT
    search.time_limit.FromMilliseconds(250)

    solution = routing.SolveWithParameters(search)
    if solution is None:
        raise RuntimeError("OR-Tools could not find a feasible delivery route")

    order_map = {o.order_id: o for o in orders}
    runs: list[PlannedRun] = []

    for v in range(num_vehicles):
        idx = routing.Start(v)
        raw_nodes: list[dict] = []
        while not routing.IsEnd(idx):
            node = nodes[manager.IndexToNode(idx)]
            if node["kind"] != "depot":
                raw_nodes.append(node)
            idx = solution.Value(routing.NextVar(idx))

        if not raw_nodes:
            continue

        # Coalesce consecutive pickup visits at the same hub into a single pickup stop.
        stops: list[PlannedStop] = []
        for n in raw_nodes:
            if (
                stops
                and n["kind"] == "pickup"
                and stops[-1].kind == "pickup"
                and stops[-1].hub_id == n["hub_id"]
            ):
                continue
            stops.append(
                PlannedStop(
                    seq=len(stops) + 1,
                    kind=n["kind"],
                    lat=n["lat"],
                    lng=n["lng"],
                    hub_id=n["hub_id"] if n["kind"] == "pickup" else None,
                    order_id=n["order_id"] if n["kind"] == "drop" else None,
                )
            )

        run_orders = [order_map[s.order_id] for s in stops if s.kind == "drop" and s.order_id]
        run_km = 0.0
        for a, b in zip(stops, stops[1:]):
            run_km += road_km(a.lat, a.lng, b.lat, b.lng)

        runs.append(
            PlannedRun(
                stops=stops,
                order_ids=[o.order_id for o in run_orders],
                total_weight_g=sum(o.total_weight_g for o in run_orders),
                planned_km=round(run_km, 2),
                baseline_km=compute_baseline_km(run_orders),
            )
        )

    return runs


def _next_run_number(db: Session) -> int:
    ids = db.scalars(select(DeliveryRun.id)).all()
    nums = []
    for rid in ids:
        if rid.startswith("RUN-") and rid[4:].isdigit():
            nums.append(int(rid[4:]))
    return (max(nums) + 1) if nums else 101


def _load_order_specs(db: Session, order_ids: list[str] | None = None) -> list[OrderDeliverySpec]:
    q = select(Order).where(Order.state == "placed")
    if order_ids:
        q = select(Order).where(Order.id.in_(order_ids), Order.state == "placed")
    orders = db.scalars(q.order_by(Order.id).with_for_update(skip_locked=True)).all()  # no-op on SQLite
    if not orders:
        return []

    specs: list[OrderDeliverySpec] = []
    for o in orders:
        buyer = db.get(Buyer, o.buyer_id)
        if not buyer:
            continue
        alloc_rows = db.execute(
            select(Lot.hub_id, Hub.lat, Hub.lng, func.sum(OrderAllocation.weight_g))
            .join(Lot, Lot.id == OrderAllocation.lot_id)
            .join(Hub, Hub.id == Lot.hub_id)
            .where(OrderAllocation.order_id == o.id)
            .group_by(Lot.hub_id, Hub.lat, Hub.lng)
            .order_by(Lot.hub_id)
        ).all()
        if not alloc_rows:
            raise ValueError(f"order {o.id} has no lot allocations to route")
        pickups = tuple(
            PickupSpec(hub_id=hub_id, lat=lat, lng=lng, weight_g=int(w_g))
            for hub_id, lat, lng, w_g in alloc_rows
        )
        specs.append(
            OrderDeliverySpec(
                order_id=o.id,
                buyer_id=buyer.id,
                buyer_lat=buyer.lat,
                buyer_lng=buyer.lng,
                pickups=pickups,
            )
        )
    return specs


def plan_delivery_runs(
    db: Session,
    order_ids: list[str] | None = None,
    van_capacity_g: int = DEFAULT_VAN_CAPACITY_G,
    actor_user_id: int | None = None,
) -> list[dict]:
    """Plan OR-Tools delivery runs for placed orders and persist DeliveryRun + Stop rows."""
    specs = _load_order_specs(db, order_ids=order_ids)
    if not specs:
        return []

    planned = solve_routes(specs, van_capacity_g=van_capacity_g)
    next_num = _next_run_number(db)
    created: list[dict] = []

    for run in planned:
        run_id = f"RUN-{next_num}"
        next_num += 1
        db.add(
            DeliveryRun(
                id=run_id,
                van_capacity_g=van_capacity_g,
                state="planned",
                planned_km=run.planned_km,
                baseline_km=run.baseline_km,
            )
        )
        db.flush()
        for stop in run.stops:
            db.add(
                Stop(
                    run_id=run_id,
                    seq=stop.seq,
                    kind=stop.kind,
                    hub_id=stop.hub_id,
                    order_id=stop.order_id,
                    lat=stop.lat,
                    lng=stop.lng,
                )
            )
        for oid in run.order_ids:
            order = db.get(Order, oid)
            if order:
                order.state = "scheduled"
        db.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="plan_delivery_run",
                entity="delivery_run",
                entity_id=run_id,
                before=None,
                after={
                    "orderIds": run.order_ids,
                    "plannedKm": run.planned_km,
                    "baselineKm": run.baseline_km,
                    "savedPct": round(run.saved_pct, 1),
                },
            )
        )
        created.append(
            {
                "id": run_id,
                "orderIds": run.order_ids,
                "totalWeightG": run.total_weight_g,
                "plannedKm": run.planned_km,
                "baselineKm": run.baseline_km,
                "savedPct": round(run.saved_pct, 1),
                "stops": [
                    {
                        "seq": s.seq,
                        "kind": s.kind,
                        "hubId": s.hub_id,
                        "orderId": s.order_id,
                        "lat": s.lat,
                        "lng": s.lng,
                    }
                    for s in run.stops
                ],
            }
        )

    db.commit()
    return created


def routing_metrics_summary(db: Session) -> dict:
    """Summarize planned vs. baseline km and percentage saved across all DeliveryRuns."""
    runs = db.scalars(select(DeliveryRun)).all()
    if not runs:
        return {"runCount": 0, "totalPlannedKm": 0.0, "totalBaselineKm": 0.0, "kmSavedPct": 0.0}
    planned = sum(r.planned_km or 0.0 for r in runs)
    baseline = sum(r.baseline_km or 0.0 for r in runs)
    saved_pct = ((baseline - planned) / baseline * 100.0) if baseline > 0 else 0.0
    return {
        "runCount": len(runs),
        "totalPlannedKm": round(planned, 2),
        "totalBaselineKm": round(baseline, 2),
        "kmSavedPct": round(saved_pct, 1),
    }
