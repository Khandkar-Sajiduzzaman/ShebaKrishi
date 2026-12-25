import { useState } from "react";
import { useLang } from "../i18n";

// A small SVG chart instead of a charting library: the farmer's screen is the one most likely
// to open on a cheap phone, and this saves about 120 kB of download and the work to parse it.
const W = 320;
const H = 190;
const PAD = { l: 44, r: 8, t: 20, b: 24 };
const FIELD = "#136a3a";
const LEAF = "#dff0e1";
const INK3 = "#5b695f";
const LINE = "#d3dad4";

export default function ForecastChart({ crop }) {
  const { t, money, num, day } = useLang();
  const history = crop.history;
  const forecast = crop.forecast;
  if (!history.length || !forecast.length) return null; // no price series yet: nothing to plot
  const todayI = history.length - 1;
  const last = history[todayI];
  const total = history.length + forecast.length;
  const [picked, setPicked] = useState(null);
  const active = picked ?? todayI;

  const values = [...history.map((h) => h.actual), ...forecast.flatMap((f) => [f.low, f.high])];
  const lo = Math.floor(Math.min(...values)) - 2;
  const hi = Math.ceil(Math.max(...values)) + 2;
  const x = (i) => PAD.l + (i / (total - 1)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const path = (pts) => pts.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");

  const actualPts = history.map((h, i) => [i, h.actual]);
  const forecastPts = [[todayI, last.actual], ...forecast.map((f, k) => [todayI + 1 + k, f.forecast])];
  const upper = [[todayI, last.actual], ...forecast.map((f, k) => [todayI + 1 + k, f.high])];
  const lower = [...forecast.map((f, k) => [todayI + 1 + k, f.low])].reverse().concat([[todayI, last.actual]]);
  const bandPath = `${path(upper)}${lower.map(([i, v]) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("")}Z`;

  const step = (hi - lo) / 4;
  const ticks = [0, 1, 2, 3, 4].map((k) => Math.round(lo + k * step));
  const labelAt = (i) => (i < todayI + 1 ? history[i].day : forecast[i - todayI - 1].day);

  const point = active <= todayI ? { v: history[active].actual, range: null } : (() => {
    const f = forecast[active - todayI - 1];
    return { v: f.forecast, range: [f.low, f.high] };
  })();

  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (total - 1));
    setPicked(Math.max(0, Math.min(total - 1, i)));
  };
  const onKey = (e) => {
    if (e.key === "ArrowRight") setPicked(Math.min(total - 1, active + 1));
    else if (e.key === "ArrowLeft") setPicked(Math.max(0, active - 1));
    else return;
    e.preventDefault();
  };

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y select-none rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-field"
        role="group"
        aria-label={t("farmer.forecast")}
        tabIndex={0}
        onPointerMove={pick}
        onPointerDown={pick}
        onKeyDown={onKey}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={LINE} strokeWidth="1" />
            <text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill={INK3}>
              {"৳" + num(v)}
            </text>
          </g>
        ))}
        {[0, 3, 6, 9, 12].filter((i) => i < total).map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill={INK3}>
            {day(labelAt(i))}
          </text>
        ))}
        <path d={bandPath} fill={LEAF} />
        <path d={path(actualPts)} fill="none" stroke={FIELD} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <path d={path(forecastPts)} fill="none" stroke={FIELD} strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
        <line x1={x(todayI)} x2={x(todayI)} y1={PAD.t - 6} y2={H - PAD.b} stroke={INK3} strokeWidth="1" strokeDasharray="2 3" />
        <text x={x(todayI)} y={PAD.t - 9} textAnchor="middle" fontSize="10" fill={INK3}>
          {t("farmer.today")}
        </text>
        <line x1={x(active)} x2={x(active)} y1={PAD.t} y2={H - PAD.b} stroke={FIELD} strokeWidth="1" opacity="0.35" />
        <circle cx={x(active)} cy={y(point.v)} r="4.5" fill="#fff" stroke={FIELD} strokeWidth="2.5" />
      </svg>

      <p className="mt-2 min-h-5 text-[13px] text-ink-2" aria-live="polite">
        <span className="font-medium text-ink">{day(labelAt(active))}</span>
        {": "}
        {active <= todayI ? t("farmer.actual") : t("farmer.forecastLine")} {money(point.v)}
        {point.range && <span className="text-ink-3">{" · "}{t("farmer.range")} {t("farmer.rangeTo", { x: money(point.range[0]), y: money(point.range[1]) })}</span>}
      </p>

      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-field" aria-hidden="true" />{t("farmer.actual")}</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-field" aria-hidden="true" />{t("farmer.forecastLine")}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-[2px] bg-leaf" aria-hidden="true" />{t("farmer.range")}</span>
      </div>
    </div>
  );
}
