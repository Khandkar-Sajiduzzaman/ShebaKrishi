// The mock JSON stands in for the API until the build round. These checks keep
// the story consistent: every figure a judge can add up must add up.
import { describe, expect, it } from "vitest";
import crops from "./crops.json";
import market from "./market.json";
import admin from "./admin.json";

const cropIds = crops.map((c) => c.id);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

describe("crops", () => {
  it.each(crops)("$id: fair price beats the paikar offer and is below Dhaka wholesale", (c) => {
    expect(c.fairPrice).toBeGreaterThan(c.paikarOffer);
    expect(c.dhakaWholesale).toBeGreaterThan(c.fairPrice);
    expect(["sell", "hold"]).toContain(c.advice);
  });

  it.each(crops)("$id: 7 days of history, then 7 forecast days inside their range", (c) => {
    expect(c.history).toHaveLength(7);
    expect(c.forecast).toHaveLength(7);
    expect(c.history.at(-1).actual).toBe(c.fairPrice);
    for (const f of c.forecast) {
      expect(f.low).toBeLessThanOrEqual(f.forecast);
      expect(f.forecast).toBeLessThanOrEqual(f.high);
    }
    const days = [...c.history, ...c.forecast].map((d) => d.day);
    expect(new Set(days).size).toBe(14);
  });

  it("has a price for grades A > B > C for every crop", () => {
    for (const id of cropIds) {
      const g = market.gradePrices[id];
      expect(g.A).toBeGreaterThan(g.B);
      expect(g.B).toBeGreaterThan(g.C);
    }
  });
});

describe("market", () => {
  it("only refers to crops that exist", () => {
    for (const x of [...market.offers, ...market.farmerLots, market.order]) expect(cropIds).toContain(x.crop);
  });

  it("prices every offer below Dhaka wholesale", () => {
    for (const o of market.offers) {
      expect(o.price).toBeLessThan(crops.find((c) => c.id === o.crop).dhakaWholesale);
      expect(o.kg % 10).toBe(0);
    }
  });

  it("has exactly one demo offer, and it matches the demo order", () => {
    const demo = market.offers.filter((o) => o.demo);
    expect(demo).toHaveLength(1);
    const [o] = demo;
    const order = market.order;
    expect([o.crop, o.grade, o.kg, o.price, o.farmers]).toEqual([order.crop, order.grade, order.kg, order.price, order.pool.length]);
  });

  it("pools the order exactly: lots add up to the order and to each hub pickup", () => {
    const { order } = market;
    expect(sum(order.pool.map((p) => p.kg))).toBe(order.kg);
    for (const hub of ["Saturia Hub", "Singair Hub"]) {
      const kg = sum(order.pool.filter((p) => p.hub === hub).map((p) => p.kg));
      expect(order.timeline.some((s) => s.label === `Picked up at ${hub} (${kg} kg)`)).toBe(true);
    }
  });

  it("keeps the ৳6 margin from the pitch: hub ৳1 + delivery ৳2 + platform ৳3", () => {
    expect(market.order.price - market.order.farmerPrice).toBe(1 + 2 + 3);
    expect(market.order.farmerPrice).toBe(market.gradePrices.tomato.A);
  });

  it("names only registered farmers in the pool", () => {
    const names = market.farmers.map((f) => f.en);
    for (const p of market.order.pool) expect(names).toContain(p.farmer);
  });

  it("pays every farmer lot above the paikar price", () => {
    for (const l of market.farmerLots) expect(l.price).toBeGreaterThan(l.paikar);
  });

  it("draws one connected route: hub → van → buyer", () => {
    const r = market.route;
    expect(r.done[0]).toEqual(r.hubs[0].pos);
    expect(r.done).toContainEqual(r.hubs[1].pos);
    expect(r.done.at(-1)).toEqual(r.van);
    expect(r.todo[0]).toEqual(r.van);
    expect(r.todo.at(-1)).toEqual(r.buyer.pos);
  });
});

describe("admin", () => {
  it("uses only run statuses the dashboard can colour", () => {
    for (const r of admin.runs) expect(["On the way", "Loading", "Delivered"]).toContain(r.status);
  });

  it("shows farmers paid above paikar every week", () => {
    for (const w of admin.weekly) expect(w.farmer).toBeGreaterThan(w.paikar);
  });
});
