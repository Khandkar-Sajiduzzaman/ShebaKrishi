import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { useNavigate } from "../lib/nav";
import { CircleAlert, CircleCheck, RefreshCw, Send } from "lucide-react";
import AppShell from "../components/AppShell";
import Pending from "../components/Pending";
import { SamplePhoto } from "../components/ProduceArt";
import { Button, GradeMark, Money, Section } from "../components/ui";
import { useLang } from "../i18n";
import { useDemo } from "../lib/demo";
import { useLive } from "../lib/useLive";
import crops from "../demo/crops.json";
import market from "../demo/market.json";

const probabilities = [
  { grade: "A", p: 92, bar: "bg-field" },
  { grade: "B", p: 6, bar: "bg-mustard" },
  { grade: "C", p: 2, bar: "bg-khata" },
];

const checks = [
  { key: "grade.colour", ok: true },
  { key: "grade.size", ok: true },
  { key: "grade.bruise", ok: true },
  { key: "grade.rot", ok: false },
];

export default function HubGrading() {
  return useDemo() ? <DemoGrading /> : <LiveGrading />;
}

const barTone = { A: "bg-field", B: "bg-mustard", C: "bg-khata" };
const photoIssues = ["photo_too_blurry", "photo_too_dark_or_bright"];

// Logged in: show what the server decided for this lot (GET /lots/{id}). Nothing here is made up.
function LiveGrading() {
  const { t, lang, num, grade } = useLang();
  const navigate = useNavigate();
  const { lotId } = useParams();
  const { state } = useLocation();
  const { data: lot, error, reload } = useLive(`/lots/${lotId}`);
  const crop = crops.find((c) => c.id === lot?.crop);
  const r = lot?.gradeResult;
  const issue = lot?.photoIssue ?? r?.photoQuality?.issue;

  return (
    <AppShell role="hub" narrow>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("grade.title")}</h1>
      {!lot ? (
        <Pending error={error} onRetry={reload} />
      ) : (
        <>
          <p className="text-sm text-ink-3">
            {lot.id}, {lot.farmerId}, {crop ? (lang === "bn" ? crop.bn : crop.en) : lot.crop}, {num(lot.weightG / 1000)} {t("kg")}
          </p>
          {state?.photo && <img src={state.photo} alt={t("lot.alt")} width="448" height="192" decoding="async" className="mt-4 h-48 w-full rounded-[10px] border border-line object-cover" />}

          <div aria-live="polite" className="mt-6">
            {lot.state === "recorded" ? (
              <p role="alert" className="text-khata">
                {t("grade.photoIssue", { why: t(`grade.issue.${photoIssues.includes(issue) ? issue : "photo_unreadable"}`) })}
              </p>
            ) : lot.state === "needs_review" ? (
              <p role="alert" className="text-khata">
                {t("grade.review", { why: t(`grade.reason.${r?.reason === "crop_mismatch" ? "crop_mismatch" : "low_confidence"}`) })}
              </p>
            ) : lot.grade ? (
              <div className="flex items-center gap-4">
                <GradeMark grade={lot.grade} size="lg" />
                <div>
                  <div className="font-display text-2xl font-semibold text-ink">
                    {t("grade.label")} {grade(lot.grade)}
                  </div>
                  <div className="text-[15px] text-ink-2">
                    {t("grade.confidence")} {num(Math.round((r?.confidence ?? 0) * 100))}%
                  </div>
                </div>
              </div>
            ) : null}

            {r?.probabilities && (
              <div className="mt-4 space-y-1.5">
                {["A", "B", "C"].map((g) => {
                  const p = Math.round((r.probabilities[g] ?? 0) * 100);
                  return (
                    <div key={g} className="grid grid-cols-[1.5rem_1fr_2.5rem] items-center gap-2 text-[13px] text-ink-3">
                      <span className="font-display font-semibold text-ink">{grade(g)}</span>
                      <div className="h-2 rounded-full bg-paper-2">
                        <div className={`h-2 rounded-full ${barTone[g]}`} style={{ width: `${p}%` }} />
                      </div>
                      <span className="text-right">{num(p)}%</span>
                    </div>
                  );
                })}
              </div>
            )}

            {lot.state === "graded" && (
              <Section>
                <div className="text-sm text-ink-3">{t("grade.farmerGets")}</div>
                {lot.farmerPricePoisha == null ? (
                  <p className="text-ink-2">{t("lots.pricePending")}</p>
                ) : (
                  <Money value={(lot.farmerPricePoisha / 100) * (lot.weightG / 1000)} className="text-4xl text-field" />
                )}
              </Section>
            )}
          </div>

          {r && <p className="mt-4 text-xs text-ink-3">{t("grade.model", { v: r.modelVersion })}</p>}
          <p className="mt-2 text-xs text-ink-3">{t("grade.liveNote")}</p>
          <Button variant="secondary" className="mt-4 w-full" onClick={() => navigate("/hub")}>
            <RefreshCw size={16} aria-hidden="true" /> {t("grade.another")}
          </Button>
        </>
      )}
    </AppShell>
  );
}

function DemoGrading() {
  const { t, lang, num, grade } = useLang();
  const navigate = useNavigate();
  const { state } = useLocation();
  const lot = { farmerId: "F-101", crop: "tomato", kg: 85, photo: null, ...state };
  const farmer = market.farmers.find((f) => f.id === lot.farmerId) ?? market.farmers[0];
  const crop = crops.find((c) => c.id === lot.crop);
  const price = market.gradePrices[lot.crop].A;
  const [analysing, setAnalysing] = useState(true);

  useEffect(() => {
    const id = setTimeout(() => setAnalysing(false), 1400);
    return () => clearTimeout(id);
  }, []);

  return (
    <AppShell role="hub" narrow sample next={{ to: "/buyer", label: t("demo.step3") }}>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("grade.title")}</h1>
      <p className="text-sm text-ink-3">
        L-1048, {lang === "bn" ? farmer.bn : farmer.en}, {lang === "bn" ? crop.bn : crop.en}, {num(lot.kg)} {t("kg")}
      </p>

      <div className="relative mt-4 overflow-hidden rounded-[10px] border border-line">
        {lot.photo ? <img src={lot.photo} alt={t("lot.alt")} width="448" height="192" loading="lazy" decoding="async" className="h-48 w-full object-cover" /> : <SamplePhoto crop={lot.crop} className="h-48 w-full" />}
        {analysing && (
          <div className="absolute inset-0 bg-ink/15">
            <div className="scan-line h-full border-b-2 border-field bg-gradient-to-b from-transparent to-leaf/60" />
          </div>
        )}
      </div>

      <div aria-live="polite">
        {analysing ? (
          <p className="mt-6 text-center text-[15px] text-ink-2">{t("grade.analysing")}…</p>
        ) : (
          <>
            <div className="mt-6 flex items-center gap-4">
              <GradeMark grade="A" size="lg" />
              <div>
                <div className="font-display text-2xl font-semibold text-ink">
                  {t("grade.label")} {grade("A")}, {t("grade.premium")}
                </div>
                <div className="text-[15px] text-ink-2">
                  {t("grade.confidence")} {num(92)}%
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-1.5">
              {probabilities.map((g) => (
                <div key={g.grade} className="grid grid-cols-[1.5rem_1fr_2.5rem] items-center gap-2 text-[13px] text-ink-3">
                  <span className="font-display font-semibold text-ink">{grade(g.grade)}</span>
                  <div className="h-2 rounded-full bg-paper-2">
                    <div className={`h-2 rounded-full ${g.bar}`} style={{ width: `${g.p}%` }} />
                  </div>
                  <span className="text-right">{num(g.p)}%</span>
                </div>
              ))}
            </div>

            <Section title={t("grade.checks")}>
              <ul className="space-y-2">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-center gap-2 text-[15px] text-ink">
                    {c.ok ? (
                      <CircleCheck size={17} className="shrink-0 text-field" aria-label={t("check.pass")} />
                    ) : (
                      <CircleAlert size={17} className="shrink-0 text-khata" aria-label={t("check.note")} />
                    )}
                    {t(c.key)}
                  </li>
                ))}
              </ul>
            </Section>

            <Section>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-sm text-ink-3">{t("grade.price")}</div>
                  <Money value={price} unit className="text-4xl text-ink" />
                </div>
                <div>
                  <div className="text-sm text-ink-3">{t("grade.farmerGets")}</div>
                  <Money value={price * lot.kg} className="text-4xl text-field" />
                </div>
              </div>
            </Section>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => navigate("/hub")}>
                <RefreshCw size={16} aria-hidden="true" /> {t("grade.retake")}
              </Button>
              <Button onClick={() => navigate("/buyer")}>
                <Send size={16} aria-hidden="true" /> {t("grade.publish")}
              </Button>
            </div>
            <p className="mt-4 text-xs text-ink-3">{t("grade.note")}</p>
          </>
        )}
      </div>
    </AppShell>
  );
}
