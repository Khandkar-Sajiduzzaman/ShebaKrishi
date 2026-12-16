import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Split out of AdminDashboard so the Recharts bundle loads after the figures and tables have painted.
export default function WeeklyBars({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 0, left: -14, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke="#d3dacb" vertical={false} />
        <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#6f7d72" }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "#6f7d72" }} tickLine={false} axisLine={false} tickFormatter={(v) => "৳" + v} width={44} />
        <Tooltip formatter={(v, n) => ["৳" + v, n]} contentStyle={{ borderRadius: 8, borderColor: "#d3dacb", fontSize: 12 }} />
        <Bar dataKey="paikar" name="Local paikar offer" fill="#b4342a" fillOpacity={0.55} radius={[2, 2, 0, 0]} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="farmer" name="Paid via ShebaKrishi" fill="#0e5a3a" radius={[2, 2, 0, 0]} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ResponsiveContainer>
  );
}
