// Simple drawn produce so the mockup needs no stock photos.
import { useLang } from "../i18n";
import crops from "../lib/crops";

const cropStyle = {
  tomato: { bg: "#fee2e2", fg: "#dc2626", stem: "#2f7d32" },
  mango: { bg: "#fef3c7", fg: "#f59e0b", stem: "#4d7c0f" },
  papaya: { bg: "#ffedd5", fg: "#ea580c", stem: null },
  apple: { bg: "#fee2e2", fg: "#b91c1c", stem: "#2f7d32" },
};

export function CropIcon({ crop, size = 56 }) {
  const { lang } = useLang();
  const named = crops.find((c) => c.id === crop);
  const label = named ? (lang === "bn" ? named.bn : named.en) : crop;
  const s = cropStyle[crop] ?? cropStyle.tomato; // leftover ids from an old DB must not crash
  return (
    <svg viewBox="0 0 56 56" width={size} height={size} role="img" aria-label={label}>
      <rect width="56" height="56" rx="14" fill={s.bg} />
      {crop === "mango" ? (
        <g>
          <ellipse cx="28" cy="31" rx="17" ry="12" fill={s.fg} transform="rotate(-18 28 31)" />
          <ellipse cx="22" cy="27" rx="4" ry="2.5" fill="#fff" opacity="0.35" />
          <path d="M36 17c4-3 8-2 9 0-3 3-7 3-9 0Z" fill={s.stem} />
        </g>
      ) : crop === "papaya" ? (
        // Cut open: the black seeds are what makes a papaya a papaya.
        <g transform="rotate(24 28 28)">
          <path d="M28 6c7 3 13 14 13 25 0 10-6 17-13 17s-13-7-13-17C15 20 21 9 28 6Z" fill="#5f8f2a" />
          <path d="M28 9c6 3 10.5 13 10.5 22 0 8.5-5 14.5-10.5 14.5S17.5 39.5 17.5 31C17.5 22 22 12 28 9Z" fill={s.fg} />
          <path d="M28 19c4 3 5.5 8 5.5 13s-2.5 8-5.5 8-5.5-3-5.5-8 1.5-10 5.5-13Z" fill="#fdba74" />
          {[[28, 24], [26, 28], [30, 28.5], [28, 32], [25.5, 33], [30.5, 33.5], [28, 36.5]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" fill="#1c1917" />
          ))}
        </g>
      ) : crop === "apple" ? (
        // Tall with a dip, a stem and one leaf, so it cannot be taken for a tomato.
        <g>
          <path d="M28 19c-4-4-15-3-15 9 0 10 7 19 12 19 1.5 0 2-.8 3-.8s1.5.8 3 .8c5 0 12-9 12-19 0-12-11-13-15-9Z" fill={s.fg} />
          <path d="M28 20c0-5 1-8 4-11" stroke="#6b4423" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M31 14c3-6 9-6 12-4-2 5-8 7-12 4Z" fill={s.stem} />
          <ellipse cx="19.5" cy="27" rx="2.5" ry="5" fill="#fff" opacity="0.4" />
        </g>
      ) : (
        // Wide, with the green star on top.
        <g>
          <ellipse cx="28" cy="32" rx="19" ry="15.5" fill={s.fg} />
          <ellipse cx="18" cy="28" rx="4" ry="3" fill="#fff" opacity="0.4" />
          <path d="M28 12v7l8-4-4 6 9 3-10 0-3 6-3-6-10 0 9-3-4-6 8 4Z" fill={s.stem} stroke={s.stem} strokeWidth="1.5" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
