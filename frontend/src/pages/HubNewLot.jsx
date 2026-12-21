import { useRef, useState } from "react";
import { useNavigate } from "../lib/nav";
import { Camera, ScanLine } from "lucide-react";
import { toast } from "../lib/toast";
import AppShell from "../components/AppShell";
import Pending from "../components/Pending";
import { SamplePhoto } from "../components/ProduceArt";
import { Button, Figure, Section, Segmented } from "../components/ui";
import { useLang } from "../i18n";
import { api } from "../lib/api";
import { useDemo } from "../lib/demo";
import { newIdempotencyKey } from "../lib/orders";
import { useLive } from "../lib/useLive";
import { useSession } from "../lib/session";
import crops from "../demo/crops.json";
import market from "../demo/market.json";

const field = "mt-1.5 h-12 w-full rounded-md border border-line bg-white px-3 text-base text-ink focus:outline-2 focus:outline-field";

export default function HubNewLot() {
  return useDemo() ? <NewLot farmers={market.farmers} /> : <LiveNewLot />;
}

// Logged in: the farmer list and today's figures come from the server; the lot is saved with POST /lots.
function LiveNewLot() {
  const farmers = useLive("/hubs/me/farmers");
  const today = useLive("/hubs/me/today");
  const { t } = useLang();
  if (!farmers.data || !today.data) {
    return (
      <AppShell role="hub" narrow live>
        <h1 className="font-display text-2xl font-semibold text-ink">{t("hub.liveTitle")}</h1>
        <Pending error={farmers.error || today.error} onRetry={() => (farmers.error ? farmers.reload() : today.reload())} />
      </AppShell>
    );
  }
  return <NewLot live farmers={farmers.data} today={today.data} />;
}

function NewLot({ farmers, today, live }) {
  const { t, lang, num } = useLang();
  const navigate = useNavigate();
  const { session, logout } = useSession();
  const [farmerId, setFarmerId] = useState(live ? (farmers[0]?.id ?? "") : "F-101");
  const [crop, setCrop] = useState("tomato");
  const [kg, setKg] = useState(85);
  const [photo, setPhoto] = useState(null);
  const [file, setFile] = useState(null);
  const [showError, setShowError] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);
  const lotKey = useRef(newIdempotencyKey()); // same key on a retry, so the server never makes two lots
  const weight = Number(kg);
  const weightOk = kg !== "" && weight >= 1 && weight <= 5000; // same limit as the server (MAX_KG)

  const onPhoto = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhoto(URL.createObjectURL(file));
      setFile(file);
      toast.success(t("hub.photoAdded"));
    }
  };

  const grade = async (e) => {
    e.preventDefault();
    if (!weightOk) {
      setShowError(true);
      document.getElementById("lot-kg")?.focus();
      return;
    }
    if (!live) return navigate("/hub/lots/L-1048", { state: { farmerId, crop, kg: weight, photo } });
    if (!file) return setSaveError({ code: "photo_required" });
    const form = new FormData();
    form.append("clientLotId", lotKey.current);
    form.append("farmerId", farmerId);
    form.append("crop", crop);
    form.append("kg", String(weight));
    form.append("photo", file);
    setSaving(true);
    setSaveError(null);
    try {
      const lot = await api("/lots", { method: "POST", body: form, token: session.token, headers: { "Idempotency-Key": lotKey.current } });
      navigate(`/hub/lots/${lot.id}`, { state: { photo } });
    } catch (err) {
      if (err.status === 401) logout();
      else setSaveError(err);
      setSaving(false);
    }
  };

  return (
    <AppShell role="hub" narrow sample={!live} live={live}>
      <h1 className="font-display text-2xl font-semibold text-ink">{live ? t("hub.liveTitle") : t("hub.title")}</h1>
      {!live && <p className="text-sm text-ink-3">{t("hub.agent")}</p>}

      <div className="mt-5 grid grid-cols-3 divide-x divide-line border-y border-line py-3">
        <Figure label={t("hub.todayLots")} value={num(live ? today.lots : 14)} className="pr-3" />
        <Figure label={t("hub.todayKg")} value={num(live ? today.kg : 1260)} className="px-3" />
        <Figure label={t("hub.farmersServed")} value={num(live ? today.farmers : 11)} className="pl-3" />
      </div>

      <Section title={t("hub.newLot")}>
        <form className="space-y-5" onSubmit={grade} noValidate>
          <label className="block">
            <span className="text-sm font-medium text-ink-2">{t("hub.farmer")}</span>
            <select name="farmer" value={farmerId} onChange={(e) => setFarmerId(e.target.value)} className={field}>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {(lang === "bn" && f.bn) || f.en}, {f.id}
                </option>
              ))}
            </select>
            {live && !farmers.length && <span className="mt-1 block text-sm text-khata">{t("hub.noFarmers")}</span>}
          </label>

          <div>
            <span className="text-sm font-medium text-ink-2">{t("hub.crop")}</span>
            <Segmented
              label={t("hub.crop")}
              className="mt-1.5 w-full [&>button]:h-10 [&>button]:pointer-coarse:h-11 [&>button]:flex-1"
              value={crop}
              onChange={setCrop}
              options={crops.map((c) => ({ value: c.id, label: lang === "bn" ? c.bn : c.en }))}
            />
          </div>

          <label className="block">
            <span className="text-sm font-medium text-ink-2">{t("hub.weight")}</span>
            <input
              id="lot-kg"
              name="kg"
              type="number"
              inputMode="decimal"
              min="1"
              max="5000"
              autoComplete="off"
              value={kg}
              onChange={(e) => setKg(e.target.value)}
              aria-invalid={showError && !weightOk}
              aria-describedby="lot-kg-error"
              className={field}
            />
          </label>
          <p id="lot-kg-error" aria-live="polite" className="-mt-3 text-sm text-khata">
            {showError && !weightOk ? t("hub.weightError") : ""}
          </p>

          <div>
            <span className="text-sm font-medium text-ink-2">{t("hub.photo")}</span>
            <div className="relative mt-1.5 overflow-hidden rounded-[10px] border border-line">
              {photo ? <img src={photo} alt={t("lot.alt")} width="448" height="192" decoding="async" className="h-48 w-full object-cover" /> : <SamplePhoto crop={crop} className="h-48 w-full" />}
              <span className="absolute left-2 top-2 rounded-[4px] bg-ink/70 px-1.5 py-0.5 text-xs text-white">
                {photo ? t("hub.yourPhoto") : t("hub.sampleUsed")}
              </span>
            </div>
            <label className="mt-2 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-ink-3/60 text-[15px] text-ink-2 hover:bg-paper-2 focus-within:outline-2 focus-within:outline-field">
              <Camera size={17} aria-hidden="true" /> {t("hub.takePhoto")}
              <input type="file" accept={live ? "image/jpeg" : "image/*"} capture="environment" className="sr-only" onChange={onPhoto} />
            </label>
          </div>

          {saveError && (
            <p role="alert" className="text-sm text-khata">
              {saveError.code === "photo_required" ? t("hub.photoRequired") : t("hub.saveError", { code: saveError.code })}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={saving || (live && !farmers.length)}>
            <ScanLine size={18} aria-hidden="true" /> {saving ? t("hub.saving") : t("hub.grade")}
          </Button>
        </form>
      </Section>
    </AppShell>
  );
}
