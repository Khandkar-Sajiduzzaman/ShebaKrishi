import { lazy, Suspense, useState } from "react";
import { useParams } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import { toast } from "../lib/toast";
import AppShell from "../components/AppShell";
import ConfirmDialog from "../components/ConfirmDialog";
import Pending from "../components/Pending";
import { Button, Card, GradeMark, Money, Section, Stamp } from "../components/ui";
import { Link } from "../lib/nav";
import { useLang } from "../i18n";
import { useDemo } from "../lib/demo";
import { useLive } from "../lib/useLive";
import { useSession } from "../lib/session";
import { api } from "../lib/api";
import { explainOrderError, stateVariant } from "../lib/orders";
import market from "../demo/market.json";
import crops from "../demo/crops.json";

// The map brings Leaflet and its CSS (the heaviest part of this page), and the order form is a
// different screen, so neither is downloaded until it is shown. The bill and timeline paint first.
const RouteMap = lazy(() => import("../components/RouteMap"));
const PlaceOrder = lazy(() => import("./PlaceOrder"));

// Same box as the map, so the page does not jump when the map arrives.
const MapPlaceholder = () => <div className="skeleton h-80 w-full rounded-2xl" role="img" aria-label="Loading map" />;

const fromPoisha = (poisha) => poisha / 100;

function OrderTracking() {
  const { orderId } = useParams();
  const demo = useDemo();
  const { t, lang, num, money, day, d, time } = useLang();
  const { session, logout } = useSession();
  const live = useLive(demo ? null : `/orders/${orderId}`);
  const liveCrops = useLive(demo ? null : "/crops");
  const [delivered, setDelivered] = useState(false); // demo only: no server to record the delivery
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const o = demo ? market.order : live.data;
  if (!o) {
    return (
      <AppShell role="buyer">
        <Pending error={live.error} onRetry={live.reload} />
      </AppShell>
    );
  }

  const route = demo ? market.route : o.route;
  const isDelivered = demo ? delivered : o.state === "delivered";
  const isCancelled = !demo && o.state === "cancelled";
  const state = demo ? (isDelivered ? "delivered" : "in_transit") : o.state;
  const s = o.split;
  const total = fromPoisha(s.totalPoisha);
  const toFarmers = fromPoisha(s.farmersPoisha);
  const share = Math.round((s.farmersPoisha / s.totalPoisha) * 100);
  const farmers = new Set(o.pool.map((p) => p.farmer)).size;
  const crop = (demo ? crops : liveCrops.data ?? []).find((c) => c.id === o.crop);
  const wholesale = crop?.dhakaWholesale;
  const saved = wholesale == null ? null : o.kg * (wholesale - o.price);
  const rows = [
    ["order.toFarmers", s.farmersPoisha],
    ["order.toHubs", s.hubPoisha],
    ["order.toDelivery", s.deliveryPoisha],
    ["order.toPlatform", s.platformPoisha],
  ];

  const timeline = demo
    ? delivered
      ? [
          ...o.timeline.map((x) => ({ ...x, time: x.time === "Now" ? "11:50 AM" : x.time, done: true, current: false })),
          { time: "12:36 PM", label: "delivered", done: true, current: true },
        ].filter((x) => x.label !== "Expected delivery in Banani")
      : o.timeline
    : o.timeline;

  const eventLabel = (x) => {
    if (x.label === "delivered" || x.event === "delivered") return t("order.deliveredEvent", { x: money(toFarmers), n: num(farmers) });
    if (x.event) return t(`order.event.${x.event}`, { lots: num(x.lots ?? 0), hubs: num(x.hubs ?? 0), run: x.run });
    return d(x.label);
  };

  const cancel = async () => {
    try {
      await api(`/orders/${orderId}/cancel`, { method: "POST", token: session?.token });
      toast.success(t("order.cancelToast", { id: orderId }));
    } catch (err) {
      if (err.status === 401) return logout();
      toast.error(explainOrderError(err, t, num));
    }
    live.reload(); // also after a refusal: the order has moved on since this page loaded
  };

  const release = async () => {
    if (demo) {
      setDelivered(true);
      toast.success(t("order.toast", { x: money(toFarmers), n: num(farmers) }), { description: t("order.toastDesc", { kg: num(o.kg) }) });
      return;
    }
    try {
      await api(`/orders/${orderId}/deliver`, { method: "POST", token: session?.token });
      live.reload();
      toast.success(t("order.toast", { x: money(toFarmers), n: num(farmers) }), { description: t("order.toastDesc", { kg: num(o.kg) }) });
    } catch (err) {
      if (err.status === 401) return logout();
      toast.error(explainOrderError(err, t, num));
    }
  };

  return (
    <AppShell role="buyer" sample={demo} next={demo ? { to: "/admin", label: t("order.next") } : undefined}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold text-ink">{t("order.title", { id: o.id })}</h1>
        <Stamp variant={stateVariant[state]}>{demo ? t(isDelivered ? "order.delivered" : "order.onTheWay") : t(`order.state.${state}`)}</Stamp>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-[15px] text-ink-2">
        {d(o.buyer)} <span className="text-ink-3">·</span> {num(o.kg)} {t("kg")} {crop ? crop[lang === "bn" ? "bn" : "en"] : o.crop}
        <GradeMark grade={o.grade} />
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.45fr_1fr]">
        <div>
          {!isCancelled && (
            <Suspense fallback={<MapPlaceholder />}>
              <RouteMap route={route} kg={o.kg} />
            </Suspense>
          )}
          <Section title={demo ? t("order.runTitle", { id: "RUN-118" }) : t("order.timelineTitle")} className="mt-6">
            <ol className="relative ml-2 border-l-2 border-line">
              {timeline.map((x) => (
                <li key={x.label} className="reveal relative pb-4 pl-5 last:pb-0" style={{ "--i": 0 }}>
                  <span
                    className={`absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 ${
                      x.current ? "pulse-ring border-river bg-river ring-4 ring-river-tint" : x.done ? "border-field bg-field" : "border-line bg-paper"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="block text-[13px] text-ink-3">{time(x.time)}</span>
                  <span className={`text-[15px] ${x.current ? "font-semibold text-ink" : x.done ? "text-ink" : "text-ink-3"}`}>
                    {eventLabel(x)}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        {isCancelled ? (
          <Card className="self-start p-5">
            <p className="text-[15px] text-ink">{t("order.cancelledNote")}</p>
            <Button as={Link} to="/buyer" variant="secondary" className="mt-3">{t("order.backCatalogue")}</Button>
          </Card>
        ) : (
        <div>
          <Card className="p-5">
            <div className="flex items-baseline justify-between border-b border-dashed border-line pb-3">
              <span className="font-display text-lg font-semibold text-ink">{t("order.memo")}</span>
              {demo && <span className="text-[13px] text-ink-3">{day("Dec 3")}, {num("2026")}</span>}
            </div>
            <dl className="divide-y divide-line text-[15px]">
              {rows.map(([key, poisha]) => (
                <div key={key} className="flex justify-between gap-3 py-2.5">
                  <dt className="text-ink">{t(key)}</dt>
                  <dd className="tabular-nums"><Money value={fromPoisha(poisha)} className="text-base text-ink" /></dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="font-medium text-ink">{t("order.youPay")}</dt>
                <dd>
                  <Money value={total} className="text-3xl text-ink" />
                </dd>
              </div>
            </dl>
            <p className="mt-1 rounded-[4px] bg-mustard-tint px-3 py-2 text-[15px] text-ink">
              {t("order.farmersReceive", { x: money(toFarmers), p: num(share) })}
            </p>
            {saved != null && (
              <p className="mt-2 px-3 text-[15px] text-river">
                {t("order.lessThanWholesale", { x: money(saved), w: money(wholesale) })}
              </p>
            )}
            <Button className="mt-5 w-full" onClick={() => setConfirming(true)} disabled={isDelivered}>
              <CircleCheck size={17} aria-hidden="true" />
              {isDelivered ? t("order.confirmed") : t("order.confirm")}
            </Button>
            <ConfirmDialog
              open={confirming}
              onOpenChange={setConfirming}
              title={t("order.dialogTitle")}
              description={t("order.dialogDesc", { x: money(toFarmers), n: num(farmers) })}
              confirmLabel={t("order.release")}
              onConfirm={release}
            />
            {!demo && o.state === "placed" && (
              <>
                <Button variant="secondary" className="mt-2 w-full" onClick={() => setCancelling(true)}>
                  {t("order.cancel")}
                </Button>
                <ConfirmDialog
                  open={cancelling}
                  onOpenChange={setCancelling}
                  title={t("order.cancelTitle")}
                  description={t("order.cancelDesc", { kg: num(o.kg) })}
                  confirmLabel={t("order.cancel")}
                  cancelLabel={t("order.cancelKeep")}
                  onConfirm={cancel}
                />
              </>
            )}
            {isDelivered && (
              <p className="mt-2 text-[13px] text-ink-3" aria-live="polite">
                {t("order.releaseNote", { kg: num(o.kg) })}
              </p>
            )}
          </Card>

          <Section title={t("order.poolTitle", { n: num(o.pool.length) })} aside={t("order.hubsAside", { n: num(new Set(o.pool.map((p) => p.hub)).size) })}>
            <table className="w-full text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-ink-3">
                  <th className="pb-1 font-normal">{t("ladder.farmer")}</th>
                  <th className="pb-1 font-normal">{t("order.col.hub")}</th>
                  <th className="pb-1 text-right font-normal">{t("order.col.kg")}</th>
                  <th className="pb-1 text-right font-normal">{t("order.lot")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.pool.map((p) => (
                  <tr key={p.lot}>
                    <td className="py-2 text-ink">{d(p.farmer)}</td>
                    <td className="py-2 text-ink-2">{d(p.hub.replace(" Hub", ""))}</td>
                    <td className="py-2 text-right tabular-nums">{num(p.kg)}</td>
                    <td className="py-2 text-right text-ink-3">{p.lot}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
        )}
      </div>
    </AppShell>
  );
}

// /buyer/orders/new places an order; any other id shows that order's delivery.
export default function BuyerOrder() {
  return useParams().orderId === "new" ? <PlaceOrder /> : <OrderTracking />;
}
