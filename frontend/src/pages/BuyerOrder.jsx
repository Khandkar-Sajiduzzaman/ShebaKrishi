import { lazy, Suspense, useState } from "react";
import { useParams } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import { toast } from "../lib/toast";
import AppShell from "../components/AppShell";
import ConfirmDialog from "../components/ConfirmDialog";
import { Button, Card, GradeMark, Money, Section, Stamp } from "../components/ui";
import { useLang } from "../i18n";
import market from "../demo/market.json";
import crops from "../demo/crops.json";

// The map brings Leaflet and its CSS (the heaviest part of this page), and the order form is a
// different screen, so neither is downloaded until it is shown. The bill and timeline paint first.
const RouteMap = lazy(() => import("../components/RouteMap"));
const PlaceOrder = lazy(() => import("./PlaceOrder"));

// Same box as the map, so the page does not jump when the map arrives.
const MapPlaceholder = () => <div className="skeleton h-80 w-full rounded-2xl" role="img" aria-label="Loading map" />;

function OrderTracking() {
  const { t, lang, num, money, day, d, time } = useLang();
  const o = market.order;
  const [delivered, setDelivered] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const produce = o.kg * o.price;
  const total = produce + o.deliveryFee;
  const toFarmers = o.kg * o.farmerPrice;
  const share = Math.round((toFarmers / total) * 100);
  const wholesale = crops.find((c) => c.id === o.crop).dhakaWholesale;
  const saved = o.kg * (wholesale - o.price);

  const timeline = delivered
    ? [
        ...o.timeline.map((s) => ({ ...s, time: s.time === "Now" ? "11:50 AM" : s.time, done: true, current: false })),
        { time: "12:36 PM", label: "delivered", done: true, current: true },
      ].filter((s) => s.label !== "Expected delivery in Banani")
    : o.timeline;

  const release = () => {
    setDelivered(true);
    toast.success(t("order.toast", { x: money(toFarmers) }), { description: t("order.toastDesc") });
  };

  return (
    <AppShell role="buyer" sample next={{ to: "/admin", label: t("order.next") }}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold text-ink">{t("order.title", { id: o.id })}</h1>
        <Stamp variant={delivered ? "field" : "river"}>{delivered ? t("order.delivered") : t("order.onTheWay")}</Stamp>
      </div>
      <p className="text-[15px] text-ink-2">{d(o.buyer)}</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.45fr_1fr]">
        <div>
          <Suspense fallback={<MapPlaceholder />}>
            <RouteMap route={market.route} />
          </Suspense>
          <Section title={t("order.runTitle", { id: "RUN-118" })} className="mt-6">
            <ol className="relative ml-2 border-l-2 border-line">
              {timeline.map((s) => (
                <li key={s.label} className="reveal relative pb-4 pl-5 last:pb-0" style={{ "--i": 0 }}>
                  <span
                    className={`absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 ${
                      s.current ? "pulse-ring border-river bg-river ring-4 ring-river-tint" : s.done ? "border-field bg-field" : "border-line bg-paper"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="block text-[13px] text-ink-3">{time(s.time)}</span>
                  <span className={`text-[15px] ${s.current ? "font-semibold text-ink" : s.done ? "text-ink" : "text-ink-3"}`}>
                    {s.label === "delivered" ? t("order.deliveredEvent", { x: money(toFarmers) }) : d(s.label)}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <div>
          <Card className="p-5">
            <div className="flex items-baseline justify-between border-b border-dashed border-line pb-3">
              <span className="font-display text-lg font-semibold text-ink">{t("order.memo")}</span>
              <span className="text-[13px] text-ink-3">{day("Dec 3")}, {num("2026")}</span>
            </div>
            <dl className="divide-y divide-line text-[15px]">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="flex items-center gap-2 text-ink">
                  {crops.find((c) => c.id === o.crop)[lang === "bn" ? "bn" : "en"]} <GradeMark grade="A" />
                  <span className="text-ink-3">
                    {num(o.kg)} {t("kg")} × {money(o.price)}
                  </span>
                </dt>
                <dd className="tabular-nums">{money(produce)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-ink">{t("order.delivery")}</dt>
                <dd className="tabular-nums">{money(o.deliveryFee)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="font-medium text-ink">{t("order.total")}</dt>
                <dd>
                  <Money value={total} className="text-3xl text-ink" />
                </dd>
              </div>
            </dl>
            <p className="mt-1 rounded-[4px] bg-mustard-tint px-3 py-2 text-[15px] text-ink">
              {t("order.farmersReceive", { x: money(toFarmers), p: num(share) })}
            </p>
            <p className="mt-2 px-3 text-[15px] text-river">
              {t("order.lessThanWholesale", { x: money(saved), w: money(wholesale) })}
            </p>
            <Button className="mt-5 w-full" onClick={() => setConfirming(true)} disabled={delivered}>
              <CircleCheck size={17} aria-hidden="true" />
              {delivered ? t("order.confirmed") : t("order.confirm")}
            </Button>
            <ConfirmDialog
              open={confirming}
              onOpenChange={setConfirming}
              title={t("order.dialogTitle")}
              description={t("order.dialogDesc", { x: money(toFarmers) })}
              confirmLabel={t("order.release", { x: money(toFarmers) })}
              onConfirm={release}
            />
            {delivered && (
              <p className="mt-2 text-[13px] text-ink-3" aria-live="polite">
                {t("order.releaseNote")}
              </p>
            )}
          </Card>

          <Section title={t("order.pooled")} aside={t("order.pooledAside")}>
            <table className="w-full text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-ink-3">
                  <th className="pb-1 font-normal">{t("ladder.farmer")}</th>
                  <th className="pb-1 font-normal">{t("order.col.hub")}</th>
                  <th className="pb-1 text-right font-normal">{t("order.col.kg")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.pool.map((p) => (
                  <tr key={p.lot}>
                    <td className="py-2 text-ink">{d(p.farmer)}</td>
                    <td className="py-2 text-ink-2">{d(p.hub.replace(" Hub", ""))}</td>
                    <td className="py-2 text-right tabular-nums">{num(p.kg)}</td>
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
