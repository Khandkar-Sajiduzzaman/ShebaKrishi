import { useLang } from "../i18n";
import { cn } from "../lib/utils";

const buttonVariants = {
  primary: "bg-field text-white hover:bg-field-2",
  secondary: "border border-line bg-white text-ink hover:bg-paper-2",
  ghost: "text-ink-2 hover:bg-paper-2",
};
const buttonSizes = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-[15px]",
  lg: "h-12 px-5 text-base",
};

export function Button({ as: Comp = "button", variant = "primary", size = "md", className, ...props }) {
  return (
    <Comp
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.97]",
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
    <section className={cn("mt-8 border-t border-line pt-4", className)}>
      {(title || aside) && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          {title && <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>}
          {aside && <div className="text-sm text-ink-3">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

// For real objects only (a lot, a receipt), never as page decoration.
export function Card({ className, ...props }) {
  return <div className={cn("rounded-[10px] border border-line bg-white", className)} {...props} />;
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
        "inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-px text-xs font-medium whitespace-nowrap",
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
  const dims = size === "lg" ? "h-20 w-20 text-5xl rounded-xl" : "h-6 w-6 text-sm rounded-[4px]";
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center font-display font-bold", dims, gradeTone[grade])}
      role="img"
      aria-label={`Grade ${grade}`}
    >
      {grade}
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
    <div className={cn("inline-flex rounded-md border border-line bg-white p-0.5", className)} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 cursor-pointer rounded-[5px] px-3 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-field",
            value === o.value ? "bg-field text-white" : "text-ink-2 hover:bg-paper-2"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
