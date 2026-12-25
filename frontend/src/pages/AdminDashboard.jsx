import { lazy, Suspense, useState } from "react";
import AppShell from "../components/AppShell";
import { Button, Card, Figure, Section, Stamp } from "../components/ui";
import { useLang } from "../i18n";
import { useLive } from "../lib/useLive";
import { useSession } from "../lib/session";
import { api } from "../lib/api";
import { toast } from "../lib/toast";
import PageHead from "../components/PageHead";
import Pending from "../components/Pending";
import HubAgents from "../components/HubAgents";

const WeeklyBars = lazy(() => import("../components/WeeklyBars"));

const runTone = { "On the way": "river", Loading: "mustard", Delivered: "field", Planned: "plain" };
const payTone = { succeeded: "field", needs_attention: "mustard", failed: "mustard" };

const models = [
  { name: "Price forecast", method: "LightGBM or a simple method, whichever is closer", metric: "Error (MAPE)", target: "under 10%" },
  { name: "Photo grading", method: "MobileNetV3, transfer learning", metric: "Accuracy on held-out photos", target: "over 85%" },
  { name: "Pooling and routing", method: "Assignment heuristic + OR-Tools", metric: "Km saved vs separate trips", target: "over 30%" },
];

export default function AdminDashboard() {
  const { t, lang, num, money, day, d } = useLang();
  const { session, logout } = useSession();
  const [planning, setPlanning] = useState(false);
  const [paying, setPaying] = useState(false);
  // Everything is live except the model targets list, which is fixed text.
  const liveRuns = useLive("/admin/runs");
  const liveModels = useLive("/admin/models/metrics");
  const runs = liveRuns.data?.runs;
  const livePayouts = useLive("/admin/payouts");
  const liveOverview = useLive("/admin/overview");
  const overview = liveOverview.data;
  const kpiRow = (k) => [
    { label: t("admin.kpi.orders"), value: money(Math.round(k.orderValue)), note: t("admin.kpi.ordersNote", { n: num(k.orders) }) },
    { label: t("admin.kpi.farmers"), value: num(k.activeFarmers), note: t("admin.kpi.farmersNote") },
    {
      label: t("admin.kpi.uplift"),
      value: k.upliftPct == null ? "—" : `${k.upliftPct > 0 ? "+" : ""}${num(k.upliftPct)}%`,
      note: t(k.upliftPct == null ? "admin.kpi.upliftNone" : "admin.kpi.upliftNote"),
    },
    { label: t("admin.kpi.paid"), value: money(Math.round(k.paidToFarmers)), note: t("admin.kpi.paidNote") },
  ];
  const kpis = overview && kpiRow(overview.kpis);
  const payouts = livePayouts.data;
  const fc = liveModels.data?.forecast;
  const rt = liveModels.data?.routing;

  const planRuns = async () => {
    setPlanning(true);
    try {
      const r = await api("/admin/runs/plan", { method: "POST", token: session?.token });
      liveRuns.reload();
      liveModels.reload(); // the km-saved line is the point of planning a run
      toast.success(t(r.count ? "admin.planned" : "admin.nothingToPlan", { n: num(r.count) }));
    } catch (err) {
      if (err.status === 401) return logout();
      toast.error(err.message);
    } finally {
      setPlanning(false);
    }
  };

  const payFarmers = async () => {
    setPaying(true);
    try {
      const r = await api("/admin/payouts/run", { method: "POST", token: session?.token });
      livePayouts.reload();
      liveOverview.reload();
      if (r.needsAttention) toast.error(t("admin.payStuck", { n: num(r.needsAttention) }));
      else toast.success(t(r.paid ? "admin.payDone" : "admin.payNothing", { n: num(r.paid) }));
    } catch (err) {
      if (err.status === 401) return logout();
      toast.error(err.message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <AppShell role="admin">
      <PageHead scene="admin">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">{t("admin.title")}</h1>
        <p className="text-[15px]">{t("admin.sub")}</p>
      </PageHead>

      {kpis && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {kpis.map((k, i) => (
            <div key={k.label} style={{ "--i": i }} className="stand">
              <Card className="tilt h-full p-4"><Figure {...k} /></Card>
            </div>
          ))}
        </div>
      )}
      {!overview && session && <Pending error={liveOverview.error} onRetry={liveOverview.reload} />}

      <div className="grid gap-x-10 lg:grid-cols-[1.3fr_1fr]">
        <Section title={t("admin.chart")} aside={t("admin.weekly")}>
          {overview?.weekly.length === 0 && <p className="mt-3 text-ink-3">{t("admin.noWeeks")}</p>}
          {overview?.weekly.length > 0 && (
            <>
              <div className="h-64">
                <Suspense fallback={<div className="skeleton h-full w-full rounded-2xl" role="img" aria-label="Loading chart" />}>
                  <WeeklyBars data={overview.weekly} />
                </Suspense>
              </div>
              <div className="mt-2 flex gap-4 text-xs text-ink-3">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-field" />{t("admin.viaApp")}</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-khata/55" />{t("admin.paikar")}</span>
              </div>
            </>
          )}
        </Section>

        <Section title={t("admin.models")} aside={t("admin.modelsAside")}>
          <ul className="divide-y divide-line">
            {models.map((m) => (
              <li key={m.name} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium text-ink">{d(m.name)}</span>
                  <Stamp variant="plain">{t("admin.target", { x: d(m.target) })}</Stamp>
                </div>
                <div className="text-[13px] text-ink-3">
                  {t("admin.measured", { method: d(m.method), metric: lang === "bn" ? d(m.metric) : m.metric.toLowerCase() })}
                </div>
              </li>
            ))}
          </ul>
          {fc && rt && (
            <p className="mt-3 text-[13px] text-ink-3">
              {t("admin.live", { lgbm: num(fc.lgbmSeries), total: num(fc.seriesCount), saved: num(rt.kmSavedPct), runs: num(rt.runCount) })}
            </p>
          )}
        </Section>
      </div>

      <div className="defer-paint grid gap-x-10 lg:grid-cols-2">
        <Section title={t("admin.runs")} aside={session && (
          <Button size="sm" onClick={planRuns} disabled={planning}>{t("admin.planRuns")}</Button>
        )}>
          <div className="overflow-x-auto rounded-2xl bg-white px-4 py-3 shadow-soft">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-[13px] text-ink-3">
                <th className="pb-1 font-normal">{t("admin.col.run")}</th>
                <th className="pb-1 font-normal">{t("admin.col.hubs")}</th>
                <th className="pb-1 text-right font-normal">{t("admin.col.drops")}</th>
                <th className="pb-1 text-right font-normal">{t("admin.col.kg")}</th>
                <th className="pb-1 text-right font-normal">{t("admin.col.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(runs ?? []).map((r) => (
                <tr key={r.id}>
                  <td className="py-2 text-ink">{r.id}</td>
                  <td className="py-2 text-ink-2">{d(r.hubs)}</td>
                  <td className="py-2 text-right tabular-nums">{num(r.drops)}</td>
                  <td className="py-2 text-right tabular-nums">{num(r.kg)}</td>
                  <td className="py-2 text-right">
                    <Stamp variant={runTone[r.status]}>{d(r.status)}</Stamp>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {!runs && <Pending error={liveRuns.error} onRetry={liveRuns.reload} />}
          {runs?.length === 0 && <p className="mt-3 text-ink-3">{t("admin.noRuns")}</p>}
        </Section>

        <Section title={t("admin.hubs")} aside={t("admin.thisWeek")}>
          <div className="overflow-x-auto rounded-2xl bg-white px-4 py-3 shadow-soft">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-[13px] text-ink-3">
                <th className="pb-1 font-normal">{t("admin.col.hub")}</th>
                <th className="pb-1 text-right font-normal">{t("admin.col.farmers")}</th>
                <th className="pb-1 text-right font-normal">{t("admin.col.kg")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {overview?.hubs.map((h) => (
                <tr key={h.name}>
                  <td className="py-2 text-ink">{d(h.name.replace(" Hub", ""))}</td>
                  <td className="py-2 text-right tabular-nums">{num(h.farmers)}</td>
                  <td className="py-2 text-right tabular-nums">{num(h.kgWeek)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Section>
      </div>

      {session && overview && <HubAgents hubs={overview.hubs} />}

      {session && (
        <Section title={t("admin.payouts")} aside={
          <Button size="sm" onClick={payFarmers} disabled={paying || !payouts?.dueOrders}>{t("admin.payFarmers")}</Button>
        }>
          {payouts && (
            <p className="text-[15px] text-ink-2">
              {payouts.dueOrders ? t("admin.payDue", { n: num(payouts.dueOrders) }) : t("admin.payNoneDue")} {t("admin.paySimulated")}
            </p>
          )}
          {payouts?.payouts.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="text-left text-[13px] text-ink-3">
                    <th className="pb-1 font-normal">{t("admin.col.farmer")}</th>
                    <th className="pb-1 font-normal">{t("admin.col.order")}</th>
                    <th className="pb-1 text-right font-normal">{t("admin.col.amount")}</th>
                    <th className="pb-1 text-right font-normal">{t("admin.col.status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {payouts.payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 text-ink">{p.farmer[lang]}</td>
                      <td className="py-2 text-ink-2">{p.order}</td>
                      <td className="py-2 text-right tabular-nums">{money(p.amount)}</td>
                      <td className="py-2 text-right">
                        <Stamp variant={payTone[p.state] ?? "plain"}>{t(`admin.pay.${p.state}`)}</Stamp>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!payouts && <Pending error={livePayouts.error} onRetry={livePayouts.reload} />}
        </Section>
      )}
    </AppShell>
  );
}
