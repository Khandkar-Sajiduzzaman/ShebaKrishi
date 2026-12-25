// Money as pictures. Someone who cannot read a figure still knows notes by colour and a taller pile by eye.
import { useLang } from "../i18n";

const NOTES = [
  [1000, "#7d4f8c"], [500, "#3c7a63"], [200, "#c48a1e"], [100, "#3a6ca3"], [50, "#bb6238"], [20, "#5b9440"], [10, "#c25a7a"],
  [5, "#8b8f94"], [2, "#8b8f94"], [1, "#8b8f94"],
];

// 38 -> [[20,1],[10,1],[5,1],[2,1],[1,1]]
export function toNotes(amount) {
  let left = Math.round(amount);
  return NOTES.flatMap(([value, color]) => {
    const count = Math.floor(left / value);
    left -= count * value;
    return count ? [{ value, color, count }] : [];
  });
}

export function Notes({ amount, className = "" }) {
  const { num } = useLang();
  let i = 0;
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-2 ${className}`} aria-hidden="true">
      {toNotes(amount).map(({ value, color, count }) => (
        <span key={value} className="flex items-center">
          {Array.from({ length: count > 5 ? 1 : count }, (_, k) => (
            <span
              key={k}
              className={`deal grid place-items-center border-2 border-white/70 font-display text-sm font-bold text-white shadow-soft ${value > 5 ? "h-9 w-16 rounded-md" : "h-9 w-9 rounded-full"} ${k ? "-ml-10" : ""}`}
              style={{ background: color, "--i": i++ }}
            >
              {num(String(value))}
            </span>
          ))}
          {count > 5 && <span className="ml-1 text-sm font-semibold text-ink-2">×{num(count)}</span>}
        </span>
      ))}
    </div>
  );
}

const TALLEST = 10;

// A pile of coins, `max` being the full height, so two piles can be compared at a glance.
export function CoinPile({ value, max, tone = "gold" }) {
  const coins = Math.max(1, Math.round((value / max) * TALLEST));
  const [top, side] = tone === "gold" ? ["#f7cf5c", "#c98f12"] : ["#d3d6d0", "#92978f"];
  return (
    <svg viewBox="0 0 90 132" className="h-32 w-auto" aria-hidden="true">
      {Array.from({ length: coins }, (_, i) => {
        const y = 114 - i * 10;
        return (
          <g key={i} className="coin" style={{ "--i": i }}>
            <path d={`M9 ${y} v8 a36 11 0 0 0 72 0 v-8z`} fill={side} />
            <ellipse cx="45" cy={y} rx="36" ry="11" fill={top} />
            <ellipse cx="45" cy={y} rx="26" ry="7" fill="none" stroke={side} strokeWidth="1.5" opacity="0.6" />
          </g>
        );
      })}
    </svg>
  );
}
