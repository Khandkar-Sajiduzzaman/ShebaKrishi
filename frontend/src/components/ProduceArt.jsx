// Simple drawn produce so the mockup needs no stock photos.

export function TomatoCrate({ className }) {
  const tomatoes = [
    [70, 92], [112, 88], [154, 92], [196, 90], [238, 94],
    [92, 66], [134, 62], [176, 64], [218, 68],
  ];
  return (
    <svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice" className={className} role="img" aria-label="Crate of tomatoes">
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
  potato: { bg: "#fef3c7", fg: "#b7791f", stem: null },
  onion: { bg: "#f3e8ff", fg: "#9333ea", stem: "#4d7c0f" },
};

export function CropIcon({ crop, size = 56 }) {
  const s = cropStyle[crop];
  return (
    <svg viewBox="0 0 56 56" width={size} height={size} role="img" aria-label={crop}>
      <rect width="56" height="56" rx="14" fill={s.bg} />
      {crop === "potato" ? (
        <g>
          <ellipse cx="28" cy="30" rx="17" ry="12" fill={s.fg} transform="rotate(-12 28 30)" />
          <circle cx="22" cy="27" r="1.6" fill="#78350f" />
          <circle cx="32" cy="33" r="1.6" fill="#78350f" />
          <circle cx="35" cy="25" r="1.3" fill="#78350f" />
        </g>
      ) : crop === "onion" ? (
        <g>
          <path d="M28 14c2 6 14 10 14 22a14 12 0 0 1-28 0c0-12 12-16 14-22Z" fill={s.fg} />
          <path d="M28 14v-6" stroke={s.stem} strokeWidth="3" strokeLinecap="round" />
          <path d="M28 20c-3 6-5 12-4 26M28 20c3 6 5 12 4 26" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" fill="none" />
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
