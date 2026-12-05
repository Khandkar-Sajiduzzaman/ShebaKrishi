import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import AppShell from "../components/AppShell";
import { Figure, Section, Stamp } from "../components/ui";
import admin from "../mock/admin.json";

const runTone = { "On the way": "river", Loading: "mustard", Delivered: "field" };

export default function AdminDashboard() {
  return (
    <AppShell role="admin" next={{ to: "/", label: "Back to the overview" }}>
      <h1 className="font-display text-3xl font-semibold text-ink">Manikganj pilot, December</h1>
      <p className="text-[15px] text-ink-2">10 hubs supplying Dhaka buyers.</p>

      <div className="mt-6 grid grid-cols-2 gap-y-5 border-y border-line py-4 lg:grid-cols-4 lg:divide-x lg:divide-line">
        {admin.kpis.map((k, i) => (
          <Figure key={k.label} label={k.label} value={k.value} note={k.note} className={i > 0 ? "lg:pl-5" : ""} />
        ))}
      </div>

      <div className="grid gap-x-10 lg:grid-cols-[1.3fr_1fr]">
        <Section title="Tomato: what farmers got per kg" aside="weekly average">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={admin.weekly} margin={{ top: 4, right: 0, left: -14, bottom: 0 }} barGap={2}>
                <CartesianGrid stroke="#d3dacb" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#6f7d72" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#6f7d72" }} tickLine={false} axisLine={false} tickFormatter={(v) => "৳" + v} width={44} />
                <Tooltip formatter={(v, n) => ["৳" + v, n]} contentStyle={{ borderRadius: 8, borderColor: "#d3dacb", fontSize: 12 }} />
                <Bar dataKey="paikar" name="Local paikar offer" fill="#b4342a" fillOpacity={0.55} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="farmer" name="Paid via ShebaKrishi" fill="#0e5a3a" radius={[2, 2, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-field" />Paid via ShebaKrishi</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-khata/55" />Local paikar offer</span>
          </div>
        </Section>

        <Section title="Models" aside="targets for the build round">
          <ul className="divide-y divide-line">
            {admin.models.map((m) => (
              <li key={m.name} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium text-ink">{m.name}</span>
                  <Stamp variant="plain">Target {m.target}</Stamp>
                </div>
                <div className="text-[13px] text-ink-3">
                  {m.method}. Measured as {m.metric.toLowerCase()}.
                </div>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="grid gap-x-10 lg:grid-cols-2">
        <Section title="Today's delivery runs">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-[13px] text-ink-3">
                <th className="pb-1 font-normal">Run</th>
                <th className="pb-1 font-normal">Hubs</th>
                <th className="pb-1 text-right font-normal">Drops</th>
                <th className="pb-1 text-right font-normal">Kg</th>
                <th className="pb-1 text-right font-normal">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {admin.runs.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 text-ink">{r.id}</td>
                  <td className="py-2 text-ink-2">{r.hubs}</td>
                  <td className="py-2 text-right tabular-nums">{r.drops}</td>
                  <td className="py-2 text-right tabular-nums">{r.kg}</td>
                  <td className="py-2 text-right">
                    <Stamp variant={runTone[r.status]}>{r.status}</Stamp>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="Hubs" aside="this week">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-[13px] text-ink-3">
                <th className="pb-1 font-normal">Hub</th>
                <th className="pb-1 font-normal">Agent</th>
                <th className="pb-1 text-right font-normal">Farmers</th>
                <th className="pb-1 text-right font-normal">Kg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {admin.hubs.map((h) => (
                <tr key={h.name}>
                  <td className="py-2 text-ink">{h.name.replace(" Hub", "")}</td>
                  <td className="py-2 text-ink-2">{h.agent}</td>
                  <td className="py-2 text-right tabular-nums">{h.farmers}</td>
                  <td className="py-2 text-right tabular-nums">{h.kgWeek.toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>
    </AppShell>
  );
}
