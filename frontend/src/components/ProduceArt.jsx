// Simple drawn produce so the mockup needs no stock photos.
import { useLang } from "../i18n";
import crops from "../mock/crops.json";

export function TomatoCrate({ className }) {
  const { t } = useLang();
  const tomatoes = [
    [70, 92], [112, 88], [154, 92], [196, 90], [238, 94],
    [92, 66], [134, 62], [176, 64], [218, 68],
  ];
  return (
    <svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice" className={className} role="img" aria-label={t("crate.alt")}>
      <rect width="300" height="170" fill="#e8ece3" />
      {tomatoes.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="24" fill={i === 6 ? "#e2472f" : "#dc2626"} />
          <ellipse cx={x - 8} cy={y - 9} rx="7" ry="4" fill="#fff" opacity="0.35" />
          <path d={`M${x - 8} ${y - 22} l8 4 l8 -4 l-4 7 h-8z`} fill="#2f7d32" />
        </g>
      ))}
      <circle cx="139" cy="70" r="3" fill="#7f1d1d" opacity="0.5" />
      <rect x="30" y="100" width="240" height="50" rx="6" fill="#a16207" />
      <rect x="30" y="112" width="240" height="6" fill="#854d0e" />
      <rect x="30" y="130" width="240" height="6" fill="#854d0e" />
    </svg>
  );
}

// Stand-in for the hub photo until the agent takes one: the crate for tomato, a large icon otherwise.
export function SamplePhoto({ crop, className }) {
  if (crop === "tomato") return <TomatoCrate className={className} />;
  return (
    <div className={`grid place-items-center bg-paper-2 ${className ?? ""}`}>
      <CropIcon crop={crop} size={112} />
    </div>
  );
}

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
        <g>
          <path d="M28 10c10 4 14 14 12 24-2 8-8 12-12 12s-10-4-12-12c-2-10 2-20 12-24Z" fill={s.fg} />
          <path d="M28 18c-3 6-3 14 0 22M28 18c3 6 3 14 0 22" stroke="#fde68a" strokeOpacity="0.6" strokeWidth="1.5" fill="none" />
        </g>
      ) : (
        <g>
          <circle cx="28" cy="31" r="15" fill={s.fg} />
          <ellipse cx="22" cy="25" rx="4" ry="2.5" fill="#fff" opacity="0.35" />
          <path d="M20 17l8 4 8-4-3 6h-10z" fill={s.stem} />
        </g>
      )}
    </svg>
  );
}
