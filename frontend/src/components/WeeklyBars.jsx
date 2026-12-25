import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLang } from "../i18n";

// Split out of AdminDashboard so the Recharts bundle loads after the figures and tables have painted.
export default function WeeklyBars({ data }) {
  const { t, money, day } = useLang();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 0, left: -14, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke="#d3dad4" vertical={false} />
        <XAxis dataKey="week" tickFormatter={day} tick={{ fontSize: 11, fill: "#5b695f" }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#5b695f" }} tickLine={false} axisLine={false} tickFormatter={(v) => money(v)} width={48} />
        <Tooltip formatter={(v, n) => [money(v), n]} labelFormatter={day} contentStyle={{ borderRadius: 12, borderColor: "#d3dad4", fontSize: 12 }} />
        <Bar dataKey="paikar" name={t("admin.paikar")} fill="#b3322a" fillOpacity={0.55} radius={[2, 2, 0, 0]} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="farmer" name={t("admin.viaApp")} fill="#136a3a" radius={[2, 2, 0, 0]} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ResponsiveContainer>
  );
}
