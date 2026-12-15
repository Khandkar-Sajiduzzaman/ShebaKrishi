import { lazy, Suspense, useState } from "react";
import { useParams } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import AppShell from "../components/AppShell";
import { Button, Card, GradeMark, Money, Section, Stamp } from "../components/ui";
import { taka } from "../lib/utils";
import market from "../mock/market.json";
import crops from "../mock/crops.json";

// The map brings Leaflet and its CSS (the heaviest part of this page), and the order form is a
// different screen, so neither is downloaded until it is shown.
const RouteMap = lazy(() => import("../components/RouteMap"));
const PlaceOrder = lazy(() => import("./PlaceOrder"));

// Same box as the map, so the page does not jump when the map arrives.
const MapPlaceholder = () => <div className="skeleton h-80 w-full rounded-[10px] border border-line" role="img" aria-label="Loading map" />;

function OrderTracking() {
  const o = market.order;
  const [delivered, setDelivered] = useState(false);
  const produce = o.kg * o.price;
  const total = produce + o.deliveryFee;
  const toFarmers = o.kg * o.farmerPrice;
  const share = Math.round((toFarmers / total) * 100);
  const wholesale = crops.find((c) => c.id === o.crop).dhakaWholesale;
  const saved = o.kg * (wholesale - o.price);

  const timeline = delivered
    ? [
        ...o.timeline.map((s) => ({ ...s, time: s.time === "Now" ? "11:50 AM" : s.time, done: true, current: false })),
        { time: "12:36 PM", label: `Delivered. ${taka(toFarmers)} paid to 4 farmers by bKash`, done: true, current: true },
      ].filter((s) => s.label !== "Expected delivery in Banani")
    : o.timeline;

  return (
    <AppShell role="buyer" next={{ to: "/admin", label: "See the whole network on the admin dashboard" }}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold text-ink">Order {o.id}</h1>
        <Stamp variant={delivered ? "field" : "river"}>{delivered ? "Delivered" : "On the way"}</Stamp>
      </div>
      <p className="text-[15px] text-ink-2">{o.buyer}</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.45fr_1fr]">
        <div>
          <Suspense fallback={<MapPlaceholder />}>
            <RouteMap route={market.route} />
          </Suspense>
          <Section title="Delivery run RUN-118" className="mt-6">
            <ol className="relative ml-2 border-l-2 border-line">
              {timeline.map((s) => (
                <li key={s.label} className="relative pb-4 pl-5 last:pb-0">
                  <span
                    className={`absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 ${
                      s.current ? "pulse-ring border-river bg-river ring-4 ring-river-tint" : s.done ? "border-field bg-field" : "border-line bg-paper"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="block text-[13px] text-ink-3">{s.time}</span>
                  <span className={`text-[15px] ${s.current ? "font-semibold text-ink" : s.done ? "text-ink" : "text-ink-3"}`}>
                    {s.label}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <div>
          <Card className="p-5">
            <div className="flex items-baseline justify-between border-b border-dashed border-line pb-3">
              <span className="font-display text-lg font-semibold text-ink">Delivery memo</span>
              <span className="text-[13px] text-ink-3">Dec 3, 2026</span>
            </div>
            <dl className="divide-y divide-line text-[15px]">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="flex items-center gap-2 text-ink">
                  Tomato <GradeMark grade="A" />
                  <span className="text-ink-3">
                    {o.kg} kg × {taka(o.price)}
                  </span>
                </dt>
                <dd className="tabular-nums">{taka(produce)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-ink">Delivery, pooled run</dt>
                <dd className="tabular-nums">{taka(o.deliveryFee)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="font-medium text-ink">Total</dt>
                <dd>
                  <Money value={total} className="text-3xl text-ink" />
                </dd>
              </div>
            </dl>
            <p className="mt-1 rounded-[4px] bg-mustard-tint px-3 py-2 text-[15px] text-ink">
              Farmers receive {taka(toFarmers)}, {share}% of your bill.
            </p>
            <p className="mt-2 px-3 text-[15px] text-river">
              {taka(saved)} less than Dhaka wholesale at {taka(wholesale)}/kg.
            </p>
            <Button className="mt-5 w-full" onClick={() => setDelivered(true)} disabled={delivered}>
              <CircleCheck size={17} aria-hidden="true" />
              {delivered ? "Delivery confirmed" : "Confirm delivery"}
            </Button>
            {delivered && (
              <p className="mt-2 text-[13px] text-ink-3" aria-live="polite">
                Confirming releases bKash payments to each farmer for their share of the 200 kg.
              </p>
            )}
          </Card>

          <Section title="Pooled from 4 lots" aside="2 hubs">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-ink-3">
                  <th className="pb-1 font-normal">Farmer</th>
                  <th className="pb-1 font-normal">Hub</th>
                  <th className="pb-1 text-right font-normal">Kg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.pool.map((p) => (
                  <tr key={p.lot}>
                    <td className="py-2 text-ink">{p.farmer}</td>
                    <td className="py-2 text-ink-2">{p.hub.replace(" Hub", "")}</td>
                    <td className="py-2 text-right tabular-nums">{p.kg}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
      </div>
    </AppShell>
  );
}

// /buyer/orders/new places an order; any other id shows that order's delivery.
export default function BuyerOrder() {
  return useParams().orderId === "new" ? <PlaceOrder /> : <OrderTracking />;
}
