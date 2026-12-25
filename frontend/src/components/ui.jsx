import { useLang } from "../i18n";
import { cn } from "../lib/utils";

const buttonVariants = {
  primary: "bg-field text-white shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_6px_14px_-6px_rgb(19_106_58/0.6)] hover:bg-field-2",
  secondary: "border border-line bg-white text-ink shadow-sm hover:border-field/40 hover:bg-leaf/50",
  ghost: "text-ink-2 hover:bg-paper-2",
};
const buttonSizes = {
  sm: "h-9 px-3.5 text-sm pointer-coarse:h-11",
  md: "h-11 px-5 text-[15px]",
  lg: "h-12 px-6 text-base",
};

export function Button({ as: Comp = "button", variant = "primary", size = "md", className, ...props }) {
  return (
    <Comp
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-200 active:translate-y-px",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-field disabled:pointer-events-none disabled:opacity-50",
        buttonVariants[variant],
        buttonSizes[size],
        className
      )}
      {...props}
    />
  );
}

// A ruled ledger section: a rule on top, a heading, optional aside.
export function Section({ title, aside, className, children }) {
  return (
    <section className={cn("mt-10", className)}>
      {(title || aside) && (
        <div className="mb-4 flex items-baseline justify-between gap-3">
          {title && (
            <h2 className="flex items-center gap-2.5 font-display text-xl font-semibold text-ink">
              <span className="h-5 w-1 rounded-full bg-mustard" aria-hidden="true" />
              {title}
            </h2>
          )}
          {aside && <div className="text-sm text-ink-3">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

// For real objects only (a lot, a receipt), never as page decoration.
// Spread on an element with the class "lean": it tips towards the mouse and the light follows.
export const lean = {
  onPointerMove(e) {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", ((e.clientX - box.left) / box.width).toFixed(3));
    e.currentTarget.style.setProperty("--py", ((e.clientY - box.top) / box.height).toFixed(3));
  },
  onPointerLeave(e) {
    e.currentTarget.style.removeProperty("--px");
    e.currentTarget.style.removeProperty("--py");
  },
};

export function Card({ className, ...props }) {
  return <div className={cn("rounded-2xl bg-white shadow-soft", className)} {...props} />;
}

const stampVariants = {
  field: "border-field/30 bg-leaf text-field",
  mustard: "border-mustard bg-mustard-tint text-mustard-ink",
  khata: "border-khata/30 bg-khata-tint text-khata",
  river: "border-river/30 bg-river-tint text-river",
  plain: "border-line bg-paper text-ink-2",
};

export function Stamp({ variant = "plain", className, ...props }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        stampVariants[variant],
        className
      )}
      {...props}
    />
  );
}

const gradeTone = {
  A: "bg-field text-white",
  B: "bg-mustard text-ink",
  C: "bg-khata text-white",
};

export function GradeMark({ grade, size = "sm" }) {
  const { t, grade: letter } = useLang();
  const dims = size === "lg" ? "h-20 w-20 text-5xl rounded-2xl shadow-soft" : "h-7 w-7 text-sm rounded-lg";
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center font-display font-bold", dims, gradeTone[grade])}
      role="img"
      aria-label={t("grade.aria", { g: grade })}
    >
      {letter(grade)}
    </span>
  );
}

// Taka figure in the display face, with a smaller ৳ sign.
export function Money({ value, className, unit }) {
  const { num, t } = useLang();
  return (
    <span className={cn("font-display font-semibold tabular-nums", className)}>
      <span className="mr-[0.06em] text-[0.62em] align-[0.3em]">৳</span>
      {num(value)}
      {unit && <span className="ml-0.5 font-sans text-[0.42em] font-normal text-ink-3">{t("perKg")}</span>}
    </span>
  );
}

export function Figure({ label, value, note, className }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-[13px] text-ink-3">{label}</div>
      <div className="font-display text-3xl font-semibold leading-tight text-ink">{value}</div>
      {note && <div className="text-[13px] text-ink-3">{note}</div>}
    </div>
  );
}

// A row of toggle buttons; exactly one is pressed. `label` names the group for screen readers.
export function Segmented({ options, value, onChange, label, className }) {
  return (
    <div className={cn("inline-flex rounded-xl border border-line bg-white p-1 shadow-sm", className)} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-9 pointer-coarse:h-11 cursor-pointer rounded-lg px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-field",
            value === o.value ? "bg-field text-white shadow-sm" : "text-ink-2 hover:bg-paper-2"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
