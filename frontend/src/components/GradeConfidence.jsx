import { useLang } from "../i18n";

const bars = { A: "bg-field", B: "bg-mustard", C: "bg-khata" };
export const validProb = (p) => typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 1;
export function gradeSummary(ai) {
  const p = ai?.probabilities;
  if (!p || !["A", "B", "C"].every(g => validProb(p[g])) ||
      Math.abs(p.A + p.B + p.C - 1) > .001) return null;
  const sorted = ["A", "B", "C"].sort((a, b) => p[b] - p[a]);
  return { p, top: sorted[0], second: sorted[1], margin: p[sorted[0]] - p[sorted[1]], nonC: p.A + p.B };
}

// Display evidence only; the backend state, not a frontend threshold, controls publishing.
export default function GradeConfidence({ ai }) {
  const { t, num, grade } = useLang();
  const summary = gradeSummary(ai);
  const pct = v => num(Math.round(v * 100)) + "%";
  if (!summary) return <p className="text-sm text-ink-3">{t("grade.noConfidence")}</p>;
  const { p, top, margin, nonC } = summary;
  return <div className="space-y-3">
    <p className="text-sm text-ink-2">{t("grade.confidence")}: <strong>{pct(p[top])}</strong></p>
    {["A", "B", "C"].map(g => <div key={g} className="grid grid-cols-[1.5rem_1fr_3rem] items-center gap-2 text-sm">
      <span className="font-semibold">{grade(g)}</span>
      <div className="h-2 rounded-full bg-paper-2 overflow-hidden" role="meter"
        aria-label={t("grade.label") + " " + grade(g)} aria-valuenow={Math.round(p[g] * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className={"h-full rounded-full " + bars[g]} style={{ width: (p[g] * 100) + "%" }}/>
      </div>
      <span className="text-right">{pct(p[g])}</span>
    </div>)}
    <div className="rounded-md border border-line bg-paper-2 p-3 text-sm">
      <p>{t("grade.nonC")}: <strong>{pct(nonC)}</strong></p>
      <p>{t("grade.margin")}: <strong>{num(Math.round(margin * 100))} pp</strong></p>
      <p className="mt-1 text-xs text-ink-3">{t("grade.appearanceOnly")}</p>
    </div>
    {ai?.cropCheck && <p className="text-sm text-ink-2">
      {t("grade.cropCheck")}: {ai.cropCheck.predicted ?? "—"}
      {validProb(ai.cropCheck.confidence) ? " (" + pct(ai.cropCheck.confidence) + ")" : ""}
    </p>}
  </div>;
}
