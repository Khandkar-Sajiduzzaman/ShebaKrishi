import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import PageHead from "../components/PageHead";
import { Button, GradeMark, Section, Money } from "../components/ui";
import GradeConfidence, { gradeSummary } from "../components/GradeConfidence";
import { useLang } from "../i18n";
import { useAuth } from "../lib/auth";
import { getLot, getPhoto, getGradcam, jpegOk, publishLot, retakeLot, reviewLot } from "../lib/hubLots";
import crops from "../lib/crops";

export default function HubLiveGrading() {
  const { lotId } = useParams();
  const navigate = useNavigate();
  const { t, num, lang, grade } = useLang();
  const token = useAuth()?.token;
  const [lot, setLot] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState(false);
  const [retake, setRetake] = useState(null);
  const [chosen, setChosen] = useState("");
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const lock = useRef(false);

  useEffect(() => {
    let live = true, url;
    setLot(null); setPhoto(null); setPhotoError(false); setError("");
    setRetake(null); setChosen(""); setReason(""); setChecked(false);
    if (!token || !lotId) return;
    getLot(lotId, token).then(l => { if (live) setLot(l); })
      .catch(e => { if (live) setError(e.code ?? "unknown_error"); });
    getPhoto(lotId, token).then(blob => {
      if (!live) return;
      url = URL.createObjectURL(blob); setPhoto(url);
    }).catch(() => { if (live) setPhotoError(true); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [lotId, token, reload]);

  async function act(action) {
    if (lock.current || !token || !lot) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await action();
      setReload(n => n + 1);
    } catch (e) { setError(e.code ?? "unknown_error"); }
    finally { lock.current = false; setBusy(false); }
  }

  const ai = lot?.aiGradeResult ?? (lot?.gradeResult?.decidedBy === "agent" ? null : lot?.gradeResult);
  const summary = gradeSummary(ai);
  const pending = lot?.state === "needs_review";
  const photoIssue = lot?.state === "recorded" && lot.photoIssue;
  const agent = lot?.gradeResult?.decidedBy === "agent";
  const crop = crops.find(c => c.id === lot?.crop);
  const borderline = pending && ["ab_ambiguous", "close_grades"].includes(ai?.reason) && summary;
  const canExplain = pending && ai?.modelVersion === "mobilenetv3-small-v1" && !!summary;
  const [explanation, setExplanation] = useState(null);
  const [explainError, setExplainError] = useState(false);
  const [explainRetry, setExplainRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setExplanation(null); setExplainError(false);
    if (token && canExplain && lotId) {
      getGradcam(lotId, token).then(data => {
        if (!Array.isArray(data?.heatmaps) || data.heatmaps.length !== 2) throw new Error("Invalid heatmaps");
        if (live) setExplanation(data);
      }).catch(() => { if (live) setExplainError(true); });
    }
    return () => { live = false; };
  }, [token, canExplain, lotId, explainRetry]);
  let decision = "grade.pending";
  if (pending) decision = "grade.reviewRequired";
  else if (photoIssue) decision = "grade.retakeRequired";
  else if (agent) decision = "grade.agentVerified";
  else if (lot?.grade && lot.state !== "recorded") decision = "grade.aiAccepted";

  return <AppShell role="hub" narrow live>
    <PageHead scene="hub"><h1 className="font-display text-3xl font-semibold">{t("grade.title")}</h1></PageHead>
    {!token && <p role="alert" className="mt-4 text-khata">{t("hub.loginRequired")}</p>}
    {token && !lot && !error && <p role="status" className="mt-4">{t("hub.loading")}</p>}
    {error && <div role="alert" className="mt-4 text-khata">
      <p>{t("hub.requestError", { code: error })}</p>
      <Button variant="secondary" onClick={() => setReload(n => n + 1)}>{t("hub.retry")}</Button>
    </div>}
    {lot && <>
      <p className="text-sm text-ink-3">{lot.id}, {lot.farmerId}, {crop ? (lang === "bn" ? crop.bn : crop.en) : lot.crop}, {num(lot.weightG / 1000)} {t("kg")}</p>
      {photo && <img src={photo} onError={() => setPhotoError(true)} alt={t("hub.yourPhoto")} className="mt-4 max-h-72 w-full rounded-md border border-line object-contain"/>}
      {photoError && <p role="alert" className="mt-3 text-sm text-khata">{t("grade.photoUnavailable")}</p>}
      <Section title={t("grade.checker")}>
        <div role="status" className={"rounded-md border p-3 " + (pending || photoIssue ? "border-mustard text-ink" : "border-line text-field")}>
          <p className="font-semibold">{t(decision)}</p>
          {pending && <p className="mt-1 text-sm">{t(ai?.reason === "model_unavailable" ? "grade.modelUnavailable" :
            ai?.reason === "crop_mismatch" ? "grade.cropMismatch" : borderline ? "grade.tie" : "grade.uncertain",
            { first: grade(summary?.top), second: grade(summary?.second), gap: num(Math.round((summary?.margin ?? 0) * 100)) })}</p>}
          {photoIssue && <p className="mt-1 text-sm">{t("grade.issue." + lot.photoIssue)}</p>}
          {agent && <p className="mt-1 text-sm">{t("grade.reviewReason")}: {lot.gradeResult.reason}</p>}
        </div>
        {lot.grade && <div className="mt-3 flex items-center gap-3"><GradeMark grade={lot.grade} size="lg"/><strong>{t("grade.finalGrade")} {grade(lot.grade)}</strong></div>}
        {!lot.grade && summary && pending && <p className="mt-3 text-sm">{t("grade.suggestion")}: {grade(summary.top)}</p>}
      </Section>
      <Section title={t("grade.confidence")}>
        <GradeConfidence ai={ai}/>
        {ai?.modelVersion && <p className="mt-2 text-xs text-ink-3">{ai.modelVersion}</p>}
      </Section>
      {canExplain && <Section title={t("grade.gradcam")}>
        <p className="text-sm text-ink-2">{t("grade.gradcamNote")}</p>
        {!explanation && !explainError && <p role="status" className="mt-2 text-sm">{t("grade.gradcamLoading")}</p>}
        {explainError && <div className="mt-2 text-sm" role="alert">
          <p>{t("grade.gradcamUnavailable")}</p>
          <Button variant="secondary" onClick={() => setExplainRetry(n => n + 1)}>{t("hub.retry")}</Button>
        </div>}
        {explanation && <div className="mt-3 grid grid-cols-2 gap-3">
          {explanation.heatmaps.map(cam => <figure key={cam.grade}>
            <figcaption className="text-sm font-semibold mb-1">{t("grade.label")} {grade(cam.grade)} — {num(Math.round(cam.probability * 100))}%</figcaption>
            {cam.hasSignal && cam.pngBase64 ? <img className="w-full rounded-md border border-line"
              src={"data:image/png;base64," + cam.pngBase64} alt={t("grade.gradcamAlt", {g: grade(cam.grade)})}/> :
              <p className="text-xs text-ink-3">{t("grade.gradcamNoSignal")}</p>}
          </figure>)}
        </div>}
      </Section>}
      {pending && <Section title={t("grade.manualReview")}>
        <form className="space-y-3" onSubmit={e => { e.preventDefault();
          if (chosen && checked && reason.trim() && photo && !photoError)
            act(() => reviewLot(lot.id, chosen, reason.trim(), token)); }}>
          <fieldset disabled={busy}>
            <legend className="font-medium">{t("grade.finalGrade")}</legend>
            <div className="flex gap-4 mt-2">
              {["A", "B", "C"].map(g => <label key={g} className="flex gap-2 items-center">
                <input type="radio" name="agent-grade" value={g} checked={chosen === g} onChange={() => setChosen(g)}/>{grade(g)}
              </label>)}
            </div>
          </fieldset>
          <label className="block">{t("grade.reviewReason")}
            <textarea className="mt-1 w-full rounded-md border border-line p-2" rows={3} maxLength={200} required
              value={reason} disabled={busy} onChange={e => setReason(e.target.value)}/>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={checked} disabled={busy} onChange={e => setChecked(e.target.checked)}/>
            {t("grade.reviewConfirm")}
          </label>
          <Button type="submit" className="w-full" disabled={busy || !chosen || !reason.trim() || !checked || !photo || photoError}>
            {t("grade.confirmGrade")}
          </Button>
        </form>
      </Section>}
      {["graded", "recorded"].includes(lot.state) && <Section title={t("grade.retake")}>
        <label className="block text-sm">{t("hub.takePhoto")}
          <input type="file" accept="image/jpeg,.jpg,.jpeg" capture="environment" className="block mt-2 w-full" disabled={busy}
            onChange={e => setRetake(e.target.files?.[0] ?? null)}/>
        </label>
        <p className="text-xs text-ink-3 mt-1">{t("hub.jpeg")}</p>
        <Button variant="secondary" className="mt-3 w-full" disabled={busy || !jpegOk(retake)}
          onClick={() => act(() => retakeLot(lot.id, retake, token))}>{t("grade.retake")}</Button>
      </Section>}
      {lot.state === "graded" && <Button className="mt-5 w-full" disabled={busy} onClick={() => act(() => publishLot(lot.id, token))}>{t("grade.publish")}</Button>}
      {lot.state === "listed" && <Section>
        <p role="status" className="font-semibold text-field">{t("grade.published")}</p>
        {lot.farmerPricePoisha != null && <div><p>{t("grade.price")}</p><Money value={lot.farmerPricePoisha / 100} unit/></div>}
        <Button variant="secondary" className="mt-3" onClick={() => navigate("/hub")}>{t("hub.newLot")}</Button>
      </Section>}
    </>}
  </AppShell>;
}
