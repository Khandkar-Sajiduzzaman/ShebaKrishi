// Real produce, cut out of studio photos (Unsplash licence, credits in the README) by scripts/make_crop_photos.py.
import { useLang } from "../i18n";
import { cn } from "../lib/utils";
import crops from "../lib/crops";
import tomato from "../assets/crops/tomato.webp";
import mango from "../assets/crops/mango.webp";
import papaya from "../assets/crops/papaya.webp";
import apple from "../assets/crops/apple.webp";

const photos = { tomato, mango, papaya, apple };

export function CropIcon({ crop, size = 56, className }) {
  const { lang } = useLang();
  const named = crops.find((c) => c.id === crop);
  const label = named ? (lang === "bn" ? named.bn : named.en) : crop;
  const src = photos[crop] ?? tomato; // leftover ids from an old DB must not crash
  return <img src={src} alt={label} width={size} height={size} decoding="async" style={{ width: size, height: size }} className={cn("crop-photo shrink-0 object-contain", className)} />;
}

// Crops are chosen by their photo, so nobody has to read the names.
export function CropTiles({ crops: shown, value, onChange, className }) {
  const { t, lang } = useLang();
  return (
    <div role="group" aria-label={t("hub.crop")} className={cn("grid grid-cols-4 gap-2", className)}>
      {shown.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={c.id === value}
          onClick={() => onChange(c)}
          className={cn(
            "crop-tile flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 bg-white px-1 py-2 text-[15px] font-medium",
            c.id === value ? "border-field text-field shadow-lift" : "border-transparent text-ink-2 shadow-soft"
          )}
        >
          <span aria-hidden="true"><CropIcon crop={c.id} size={48} /></span>
          {lang === "bn" ? c.bn : c.en}
        </button>
      ))}
    </div>
  );
}

// The crops on a turning ring, the nearest one large and lit. Scrolling turns it, and it drifts on its own.
export function CropRing() {
  const { lang } = useLang();
  return (
    <ul className="crop-ring">
      {[...crops, ...crops].map((c, i) => (
        <li key={i} style={{ "--i": i }} aria-hidden={i >= crops.length || undefined}>
          <img src={photos[c.id]} alt="" loading="lazy" decoding="async" />
          <span className="font-display text-2xl font-semibold sm:text-3xl">{lang === "bn" ? c.bn : c.en}</span>
        </li>
      ))}
    </ul>
  );
}

// All four crops in a heap: for a screen that has nothing to list yet.
export const CropHeap = () => (
  <div className="heap" aria-hidden="true">
    {crops.map((c, i) => <span key={c.id} style={{ "--i": i }}><CropIcon crop={c.id} size={112} /></span>)}
  </div>
);
