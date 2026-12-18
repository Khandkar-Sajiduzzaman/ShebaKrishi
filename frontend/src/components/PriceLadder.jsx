import { useLang } from "../i18n";
import { Money } from "./ui";

// One kilo of tomatoes, split by who keeps each taka. Widths share one scale (৳52 = 100%).
const SCALE = 52;
const pct = (v) => `${(v / SCALE) * 100}%`;

function Row({ title, total, children, labels }) {
  const { t } = useLang();
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-2">{title}</span>
        <span className="text-ink-3">
          {t("ladder.buyerPays")} <Money value={total} className="text-xl text-ink" />
        </span>
      </div>
      <div className="flex h-14 gap-0.5 overflow-hidden rounded-xl">{children}</div>
      {labels && <div className="fade-in mt-1.5 flex gap-px text-xs leading-tight text-ink-3" style={{ "--i": 2 }}>{labels}</div>}
    </div>
  );
}

export default function PriceLadder() {
  const { t, money } = useLang();
  return (
    <figure className="rounded-3xl border border-line/80 bg-white p-5 shadow-lift sm:p-7">
      <div className="space-y-7">
        <Row
          title={t("ladder.today")}
          total={52}
          labels={
            <>
              <span style={{ width: pct(30) }} />
              <span style={{ width: pct(5) }}>{t("ladder.faria")} {money(5)}</span>
              <span style={{ width: pct(8) }}>{t("ladder.bepari")} {money(8)}</span>
              <span style={{ width: pct(9) }}>{t("ladder.aratdar")} {money(9)}</span>
            </>
          }
        >
          <span className="grow-x flex items-center bg-field px-3 text-sm font-medium text-white" style={{ width: pct(30), "--i": 0 }}>
            {t("ladder.farmer")}&nbsp;<Money value={30} className="text-lg" />
          </span>
          <span className="grow-x bg-khata/55" style={{ width: pct(5), "--i": 1 }} />
          <span className="grow-x bg-khata/75" style={{ width: pct(8), "--i": 2 }} />
          <span className="grow-x bg-khata" style={{ width: pct(9), "--i": 3 }} />
        </Row>

        <Row
          title={t("ladder.with")}
          total={46}
          labels={
            <span className="ml-auto pr-[11.5%] text-right">
              {t("ladder.hub")} {money(1)}, {t("ladder.van")} {money(2)}, {t("ladder.platform")} {money(3)}
            </span>
          }
        >
          <span className="grow-x flex items-center bg-field px-3 text-sm font-medium text-white" style={{ width: pct(30), "--i": 5 }}>
            {t("ladder.farmer")}&nbsp;<Money value={40} className="text-lg" />
          </span>
          <span className="grow-x flex items-center justify-center bg-mustard text-sm font-semibold text-ink" style={{ width: pct(10), "--i": 6 }}>
            +{money(10)}
          </span>
          <span className="grow-x bg-ink-3/50" style={{ width: pct(1), "--i": 7 }} />
          <span className="grow-x bg-ink-3/70" style={{ width: pct(2), "--i": 7 }} />
          <span className="grow-x bg-ink-2" style={{ width: pct(3), "--i": 7 }} />
          <span
            className="grow-x flex items-center justify-center rounded-r-xl border border-dashed border-river/50 text-xs font-medium text-river"
            style={{ width: pct(6), "--i": 8 }}
          >
            −{money(6)}
          </span>
        </Row>
      </div>

      <figcaption className="fade-in mt-6 rounded-2xl bg-mustard-tint/70 p-4" style={{ "--i": 8 }}>
        <p className="text-[15px] font-semibold text-ink">
          <span className="mr-2 inline-block h-3 w-3 translate-y-0.5 rounded-md bg-mustard" aria-hidden="true" />
          {t("ladder.gain", { x: money(10), y: money(6) })}
        </p>
        <p className="mt-1 text-xs text-mustard-ink/80">{t("ladder.note")}</p>
      </figcaption>
    </figure>
  );
}
