import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, ScanLine } from "lucide-react";
import AppShell from "../components/AppShell";
import { Button, Figure, Section, Segmented } from "../components/ui";
import { useLang } from "../i18n";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { createLot, jpegOk, newClientId } from "../lib/hubLots";
import crops from "../mock/crops.json";

const field = "mt-1.5 h-12 w-full rounded-md border border-line bg-white px-3 text-base text-ink focus:outline-2 focus:outline-field";

export default function HubLiveNewLot() {
  const { t, lang, num } = useLang();
  const navigate = useNavigate();
  const token = useAuth()?.token;
  const [farmers, setFarmers] = useState(null);
  const [stats, setStats] = useState(null);
  const [farmerId, setFarmerId] = useState("");
  const [crop, setCrop] = useState("tomato");
  const [kg, setKg] = useState(85);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const attempt = useRef(null);
  const lock = useRef(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!token) return;
    let live = true;
    setFarmers(null); setStats(null); setError("");
    Promise.all([api("/hubs/me/farmers", { token }), api("/hubs/me/today", { token })])
      .then(([fs, st]) => {
        if (!live) return;
        setFarmers(fs); setStats(st); setFarmerId(fs[0]?.id ?? "");
      })
      .catch(e => { if (live) setError(e.code ?? "unknown_error"); });
    return () => { live = false; };
  }, [token, reload]);

  useEffect(() => {
    if (!photo) { setPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function edit(setter, value) {
    attempt.current = null; setError(""); setter(value);
  }

  async function submit(e) {
    e.preventDefault();
    if (lock.current || !token || !farmerId) return;
    const weight = Number(kg);
    if (!kg || !Number.isFinite(weight) || weight < 1 || weight > 2000) { setError("weight"); return; }
    if (!jpegOk(photo)) { setError("jpeg"); return; }
    const clientLotId = attempt.current ??= newClientId();
    lock.current = true; setBusy(true); setError("");
    try {
      const result = await createLot({ clientLotId, farmerId, crop, kg: String(weight), photo }, token);
      navigate("/hub/lots/" + encodeURIComponent(result.id));
    } catch (e) {
      setError(e.code ?? "unknown_error");
    } finally {
      lock.current = false; setBusy(false);
    }
  }

  return (
    <AppShell role="hub" narrow live>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("hub.liveTitle")}</h1>
      {!token ? <p role="alert" className="mt-4 text-khata">{t("hub.loginRequired")}</p> : <>
        {stats && <div className="mt-5 grid grid-cols-3 divide-x divide-line border-y border-line py-3">
          <Figure label={t("hub.todayLots")} value={num(stats.lots)} className="pr-3" />
          <Figure label={t("hub.todayKg")} value={num(stats.kg)} className="px-3" />
          <Figure label={t("hub.farmersServed")} value={num(stats.farmers)} className="pl-3" />
        </div>}
        <Section title={t("hub.newLot")}>
          {!farmers && !error && <p role="status">{t("hub.loading")}</p>}
          {!farmers && error && <Button variant="secondary" onClick={() => setReload(n => n + 1)}>{t("hub.retry")}</Button>}
          {farmers?.length === 0 && <p role="alert">{t("hub.noFarmers")}</p>}
          <form onSubmit={submit} noValidate className="space-y-5">
            <fieldset disabled={busy || !farmers?.length} className="space-y-5">
              <label className="block"><span>{t("hub.farmer")}</span>
                <select className={field} value={farmerId} onChange={e => edit(setFarmerId, e.target.value)}>
                  {farmers?.map(f => <option key={f.id} value={f.id}>{lang === "bn" ? f.bn : f.en}, {f.id}</option>)}
                </select>
              </label>
              <div><span>{t("hub.crop")}</span>
                <Segmented label={t("hub.crop")} value={crop} onChange={v => edit(setCrop, v)}
                  className="mt-1.5 w-full [&>button]:flex-1"
                  options={crops.map(c => ({ value: c.id, label: lang === "bn" ? c.bn : c.en }))}/>
              </div>
              <label className="block"><span>{t("hub.weight")}</span>
                <input className={field} type="number" min="1" max="2000" value={kg} onChange={e => edit(setKg, e.target.value)}/>
              </label>
              <div>
                <span>{t("hub.photo")}</span>
                {preview && <img className="mt-2 max-h-64 w-full rounded-md object-contain" src={preview} alt={t("hub.yourPhoto")}/>}
                <label className="mt-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-line p-2">
                  <Camera size={17} aria-hidden="true"/> {t("hub.takePhoto")}
                  <input type="file" accept="image/jpeg,.jpg,.jpeg" capture="environment" className="sr-only"
                    onChange={e => edit(setPhoto, e.target.files?.[0] ?? null)}/>
                </label>
                <p className="text-xs text-ink-3 mt-1">{t("hub.jpeg")}</p>
              </div>
              <Button type="submit" size="lg" className="w-full" disabled={busy || !farmerId || !photo}>
                <ScanLine size={18} aria-hidden="true"/> {busy ? t("grade.analysing") : t("hub.grade")}
              </Button>
            </fieldset>
            {error && <p role="alert" className="text-khata">{error === "weight" ? t("hub.weightError") :
              error === "jpeg" ? t("hub.jpeg") : t("hub.requestError", { code: error })}</p>}
          </form>
        </Section>
      </>}
    </AppShell>
  );
}
