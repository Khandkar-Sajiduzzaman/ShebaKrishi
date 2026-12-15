import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import AppShell from "../components/AppShell";
import { Figure, Section, Stamp } from "../components/ui";
import { useLang } from "../i18n";
import admin from "../mock/admin.json";

const runTone = { "On the way": "river", Loading: "mustard", Delivered: "field" };

export default function AdminDashboard() {
  const { t, lang, num, money, day, d } = useLang();
  return (
    <AppShell role="admin" next={{ to: "/", label: t("admin.next") }}>
      <h1 className="font-display text-3xl font-semibold text-ink">{t("admin.title")}</h1>
      <p className="text-[15px] text-ink-2">{t("admin.sub")}</p>

      <div className="mt-6 grid grid-cols-2 gap-y-5 border-y border-line py-4 lg:grid-cols-4 lg:divide-x lg:divide-line">
        {admin.kpis.map((k, i) => (
          <Figure key={k.label} label={d(k.label)} value={d(k.value)} note={d(k.note)} className={i > 0 ? "lg:pl-5" : ""} />
        ))}
      </div>

      <div className="grid gap-x-10 lg:grid-cols-[1.3fr_1fr]">
        <Section title={t("admin.chart")} aside={t("admin.weekly")}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={admin.weekly} margin={{ top: 4, right: 0, left: -14, bottom: 0 }} barGap={2}>
                <CartesianGrid stroke="#dad7c7" vertical={false} />
                <XAxis dataKey="week" tickFormatter={day} tick={{ fontSize: 11, fill: "#5b695f" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#5b695f" }} tickLine={false} axisLine={false} tickFormatter={(v) => money(v)} width={48} />
                <Tooltip formatter={(v, n) => [money(v), n]} labelFormatter={day} contentStyle={{ borderRadius: 12, borderColor: "#dad7c7", fontSize: 12 }} />
                <Bar dataKey="paikar" name={t("admin.paikar")} fill="#b3322a" fillOpacity={0.55} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="farmer" name={t("admin.viaApp")} fill="#136a3a" radius={[2, 2, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-field" />{t("admin.viaApp")}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-khata/55" />{t("admin.paikar")}</span>
          </div>
        </Section>

        <Section title={t("admin.models")} aside={t("admin.modelsAside")}>
          <ul className="divide-y divide-line">
            {admin.models.map((m) => (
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
        </Section>
      </div>

      <div className="grid gap-x-10 lg:grid-cols-2">
        <Section title={t("admin.runs")}>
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
              {admin.runs.map((r) => (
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
        </Section>

        <Section title={t("admin.hubs")} aside={t("admin.thisWeek")}>
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-[13px] text-ink-3">
                <th className="pb-1 font-normal">{t("admin.col.hub")}</th>
                <th className="pb-1 font-normal">{t("admin.col.agent")}</th>
                <th className="pb-1 text-right font-normal">{t("admin.col.farmers")}</th>
                <th className="pb-1 text-right font-normal">{t("admin.col.kg")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {admin.hubs.map((h) => (
                <tr key={h.name}>
                  <td className="py-2 text-ink">{d(h.name.replace(" Hub", ""))}</td>
                  <td className="py-2 text-ink-2">{d(h.agent)}</td>
                  <td className="py-2 text-right tabular-nums">{num(h.farmers)}</td>
                  <td className="py-2 text-right tabular-nums">{num(h.kgWeek)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>
    </AppShell>
  );
}
