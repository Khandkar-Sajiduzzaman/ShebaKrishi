import { apiEnabled } from "../lib/api";
import HubLiveNewLot from "./HubLiveNewLot";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, ScanLine } from "lucide-react";
import { toast } from "../lib/toast";
import AppShell from "../components/AppShell";
import { SamplePhoto } from "../components/ProduceArt";
import { Button, Figure, Section, Segmented } from "../components/ui";
import { useLang } from "../i18n";
import crops from "../mock/crops.json";
import market from "../mock/market.json";

const field = "mt-1.5 h-12 w-full rounded-md border border-line bg-white px-3 text-base text-ink focus:outline-2 focus:outline-field";

function DemoHubNewLot() {
  const { t, lang, num } = useLang();
  const navigate = useNavigate();
  const [farmerId, setFarmerId] = useState("F-101");
  const [crop, setCrop] = useState("tomato");
  const [kg, setKg] = useState(85);
  const [photo, setPhoto] = useState(null);
  const [showError, setShowError] = useState(false);
  const weight = Number(kg);
  const weightOk = kg !== "" && weight >= 1 && weight <= 2000;

  const onPhoto = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhoto(URL.createObjectURL(file));
      toast.success(t("hub.photoAdded"));
    }
  };

  const grade = (e) => {
    e.preventDefault();
    if (!weightOk) {
      setShowError(true);
      document.getElementById("lot-kg")?.focus();
      return;
    }
    navigate("/hub/lots/L-1048", { state: { farmerId, crop, kg: weight, photo } });
  };

  return (
    <AppShell role="hub" narrow>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("hub.title")}</h1>
      <p className="text-sm text-ink-3">{t("hub.agent")}</p>

      <div className="mt-5 grid grid-cols-3 divide-x divide-line border-y border-line py-3">
        <Figure label={t("hub.todayLots")} value={num(14)} className="pr-3" />
        <Figure label={t("hub.todayKg")} value={num(1260)} className="px-3" />
        <Figure label={t("hub.farmersServed")} value={num(11)} className="pl-3" />
      </div>

      <Section title={t("hub.newLot")}>
        <form className="space-y-5" onSubmit={grade} noValidate>
          <label className="block">
            <span className="text-sm font-medium text-ink-2">{t("hub.farmer")}</span>
            <select name="farmer" value={farmerId} onChange={(e) => setFarmerId(e.target.value)} className={field}>
              {market.farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {lang === "bn" ? f.bn : f.en}, {f.id}
                </option>
              ))}
            </select>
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
              max="2000"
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
              {photo ? <img src={photo} alt="Lot" width="448" height="192" decoding="async" className="h-48 w-full object-cover" /> : <SamplePhoto crop={crop} className="h-48 w-full" />}
              <span className="absolute left-2 top-2 rounded-[4px] bg-ink/70 px-1.5 py-0.5 text-xs text-white">
                {photo ? t("hub.yourPhoto") : t("hub.sampleUsed")}
              </span>
            </div>
            <label className="mt-2 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-ink-3/60 text-[15px] text-ink-2 hover:bg-paper-2 focus-within:outline-2 focus-within:outline-field">
              <Camera size={17} aria-hidden="true" /> {t("hub.takePhoto")}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onPhoto} />
            </label>
          </div>

          <Button type="submit" size="lg" className="w-full">
            <ScanLine size={18} aria-hidden="true" /> {t("hub.grade")}
          </Button>
        </form>
      </Section>
    </AppShell>
  );
}

export default function HubNewLot() {
  return apiEnabled() ? <HubLiveNewLot /> : <DemoHubNewLot />;
}
