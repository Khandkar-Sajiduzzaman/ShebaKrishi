import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLang } from "../i18n";

const FIELD = "#0e5a3a";
const LEAF = "#dcebdd";
const INK3 = "#6f7d72";
const LINE = "#d3dacb";

export default function ForecastChart({ crop }) {
  const { t, money, num, day } = useLang();
  const last = crop.history.at(-1);
  // Join the two series at today so the forecast starts where the market line ends.
  const data = [
    ...crop.history.slice(0, -1),
    { ...last, forecast: last.actual, band: [last.actual, last.actual] },
    ...crop.forecast.map((f) => ({ ...f, band: [f.low, f.high] })),
  ];

  return (
    <div>
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 16, right: 4, left: -14, bottom: 0 }}>
            <CartesianGrid stroke={LINE} vertical={false} />
            <XAxis dataKey="day" tickFormatter={day} tick={{ fontSize: 11, fill: INK3 }} interval={2} tickLine={false} axisLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: INK3 }}
              tickLine={false}
              axisLine={false}
              domain={["dataMin - 3", "dataMax + 3"]}
              tickFormatter={(v) => "৳" + num(v)}
              width={48}
            />
            <Tooltip
              formatter={(value, name) =>
                Array.isArray(value) ? [t("farmer.rangeTo", { x: money(value[0]), y: money(value[1]) }), name] : [money(value), name]
              }
              labelFormatter={day}
              contentStyle={{ borderRadius: 8, borderColor: LINE, fontSize: 12 }}
            />
            <Area dataKey="band" name={t("farmer.range")} fill={LEAF} stroke="none" fillOpacity={1} isAnimationActive={false} />
            <Line dataKey="actual" name={t("farmer.actual")} stroke={FIELD} strokeWidth={2.5} dot={false} isAnimationActive={false} />
            <Line
              dataKey="forecast"
              name={t("farmer.forecastLine")}
              stroke={FIELD}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              isAnimationActive={false}
            />
            <ReferenceLine
              x={last.day}
              stroke={INK3}
              strokeDasharray="2 3"
              label={{ value: t("farmer.today"), position: "top", fontSize: 11, fill: INK3 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-field" aria-hidden="true" />{t("farmer.actual")}</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-field" aria-hidden="true" />{t("farmer.forecastLine")}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-[2px] bg-leaf" aria-hidden="true" />{t("farmer.range")}</span>
      </div>
    </div>
  );
}
