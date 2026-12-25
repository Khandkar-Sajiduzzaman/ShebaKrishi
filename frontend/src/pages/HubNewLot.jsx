import { lazy, Suspense, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, PackagePlus, Phone, RefreshCw, ScanLine, UserPlus } from "lucide-react";
import { toast } from "../lib/toast";
import AppShell from "../components/AppShell";
import PageHead from "../components/PageHead";
import Pending from "../components/Pending";
import { CropIcon, CropTiles } from "../components/ProduceArt";
import { Button, Card, Figure, Section } from "../components/ui";
import { useLang } from "../i18n";
import { api } from "../lib/api";
import { newIdempotencyKey } from "../lib/orders";
import { useLive } from "../lib/useLive";
import { useSession } from "../lib/session";
import crops from "../lib/crops";

const AddFarmer = lazy(() => import("../components/AddFarmer"));

const field = "mt-1.5 h-12 w-full rounded-md border border-line bg-white px-3 text-base text-ink focus:outline-2 focus:outline-field";

// The farmer list and today's figures come from the server; the lot is saved with POST /lots.
export default function HubNewLot() {
  const farmers = useLive("/hubs/me/farmers");
  const today = useLive("/hubs/me/today");
  const { t } = useLang();
  if (!farmers.data || !today.data) {
    return (
      <AppShell role="hub" narrow>
        <PageHead scene="hub"><h1 className="font-display text-3xl font-semibold">{t("hub.liveTitle")}</h1></PageHead>
        <Pending error={farmers.error || today.error} onRetry={() => (farmers.error ? farmers.reload() : today.reload())} />
      </AppShell>
    );
  }
  return <NewLot farmers={farmers.data} today={today.data} />;
}

function NewLot({ farmers: listed, today }) {
  const { t, lang, num } = useLang();
  const selling = useLive("/hubs/me/sell-requests");
  const navigate = useNavigate();
  const { session, logout } = useSession();
  const [added, setAdded] = useState([]); // registered on this screen; reloading the list would clear the form
  const [adding, setAdding] = useState(false);
  const farmers = [...listed, ...added];
  const [farmerId, setFarmerId] = useState(listed[0]?.id ?? "");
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

  const takeIn = (r) => {
    setFarmerId(r.farmer.id);
    setCrop(r.crop);
    setKg(r.kg);
    document.getElementById("lot-kg")?.focus(); // scrolls there too; the real weight comes from the scale
  };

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
    <AppShell role="hub" narrow>
      <PageHead scene="hub"><h1 className="font-display text-3xl font-semibold">{t("hub.liveTitle")}</h1></PageHead>

      <Card className="grid grid-cols-3 divide-x divide-line p-4">
        <Figure label={t("hub.todayLots")} value={num(today.lots)} className="pr-3" />
        <Figure label={t("hub.todayKg")} value={num(today.kg)} className="px-3" />
        <Figure label={t("hub.farmersServed")} value={num(today.farmers)} className="pl-3" />
      </Card>

      <Section
        title={t("hub.selling")}
        aside={
          <Button variant="ghost" size="sm" aria-label={t("hub.refresh")} onClick={selling.reload}>
            <RefreshCw size={18} aria-hidden="true" />
          </Button>
        }
      >
        {!selling.data ? (
          <Pending error={selling.error} onRetry={selling.reload} />
        ) : selling.data.length ? (
          <ul className="divide-y divide-line rounded-2xl bg-white px-4 shadow-soft">
            {selling.data.map((r) => (
              <SellRow key={`${r.farmer.id}-${r.crop}`} request={r} onTakeIn={() => takeIn(r)} />
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-ink-3">{t("hub.sellingNone")}</p>
        )}
      </Section>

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
            {!farmers.length && <span className="mt-1 block text-sm text-khata">{t("hub.noFarmers")}</span>}
          </label>
          <Button type="button" variant="secondary" className="-mt-2 w-full" onClick={() => setAdding(true)}>
            <UserPlus size={18} aria-hidden="true" /> {t("addFarmer.title")}
          </Button>

          <div>
            <span className="text-sm font-medium text-ink-2">{t("hub.crop")}</span>
            <CropTiles crops={crops} value={crop} onChange={(c) => setCrop(c.id)} className="mt-1.5" />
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
              {photo ? <img src={photo} alt={t("lot.alt")} width="448" height="192" decoding="async" className="h-48 w-full object-cover" /> : <div className="grid h-48 w-full place-items-center bg-paper-2"><CropIcon crop={crop} size={96} /></div>}
              {photo && <span className="absolute left-2 top-2 rounded-[4px] bg-ink/70 px-1.5 py-0.5 text-xs text-white">{t("hub.yourPhoto")}</span>}
            </div>
            <label className="mt-2 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-ink-3/60 text-[15px] text-ink-2 hover:bg-paper-2 focus-within:outline-2 focus-within:outline-field">
              <Camera size={17} aria-hidden="true" /> {t("hub.takePhoto")}
              <input type="file" accept="image/jpeg" capture="environment" className="sr-only" onChange={onPhoto} />
            </label>
          </div>

          {saveError && (
            <p role="alert" className="text-sm text-khata">
              {saveError.code === "photo_required" ? t("hub.photoRequired") : t("hub.saveError", { code: saveError.code })}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={saving || !farmers.length}>
            <ScanLine size={18} aria-hidden="true" /> {saving ? t("hub.saving") : t("hub.grade")}
          </Button>
        </form>
      </Section>
      {adding && (
        <Suspense fallback={null}>
          <AddFarmer
            onClose={() => setAdding(false)}
            onAdded={(farmer) => {
              setAdded((a) => [...a, farmer]);
              setFarmerId(farmer.id);
              setAdding(false);
            }}
          />
        </Suspense>
      )}
    </AppShell>
  );
}

// A farmer who said "I want to sell" on their phone: call them, or fill the form below when they arrive.
function SellRow({ request: r, onTakeIn }) {
  const { t, lang, num, d, day } = useLang();
  const name = (lang === "bn" && r.farmer.bn) || r.farmer.en;
  const c = crops.find((x) => x.id === r.crop);
  const crop = c ? (lang === "bn" ? c.bn : c.en) : r.crop;
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="shrink-0" aria-hidden="true"><CropIcon crop={r.crop} size={40} /></span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-ink">{crop}, {num(r.kg)} {t("kg")}</p>
        <p className="text-sm text-ink-2">{name}, {d(r.farmer.village)}</p>
        <p className="text-[13px] text-ink-3">{day(r.date)}</p>
      </div>
      {r.phone && (
        <Button as="a" href={`tel:${r.phone}`} variant="secondary" className="w-11 shrink-0 px-0" aria-label={t("hub.call", { name })}>
          <Phone size={18} aria-hidden="true" />
        </Button>
      )}
      <Button className="shrink-0 px-3" onClick={onTakeIn} aria-label={t("hub.takeInOf", { kg: num(r.kg), crop, name })}>
        <PackagePlus size={18} aria-hidden="true" /> {t("hub.takeIn")}
      </Button>
    </li>
  );
}
