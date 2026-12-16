import { lazy, Suspense, useState } from "react";
import { MapPin, Navigation, TrendingDown, TrendingUp } from "lucide-react";
import AppShell from "../components/AppShell";
import Pending from "../components/Pending";
import { Button, Money, Section, Segmented, Stamp } from "../components/ui";
import demoCrops from "../demo/crops.json";
import { useLang } from "../i18n";
import { useDemo } from "../lib/demo";
import { useLive } from "../lib/useLive";

// recharts is ~113 kB gzip: load it after the price, advice and hub sections have painted.
const ForecastChart = lazy(() => import("../components/ForecastChart"));

export default function FarmerHome() {
  return useDemo() ? <DemoHome /> : <LiveHome />;
}

function DemoHome() {
  const { t } = useLang();
  return <Home greeting={t("farmer.hello")} place={t("farmer.location")} hubLine={t("farmer.hubInfo")} crops={demoCrops} directions />;
}

// The real farmer: name and hub from GET /farmers/me, prices from GET /crops?hub=<their hub>.
function LiveHome() {
  const { t, lang, d } = useLang();
  const me = useLive("/farmers/me");
  const prices = useLive(me.data ? `/crops?hub=${me.data.hub.id}` : null);
  if (!me.data || !prices.data) {
    const retry = () => (me.reload(), prices.reload());
    return (
      <AppShell role="farmer" narrow>
        <Pending error={me.error ?? prices.error} onRetry={retry} />
      </AppShell>
    );
  }
  const { hub } = me.data;
  return (
    <Home
      greeting={t("farmer.helloName", { name: lang === "bn" ? me.data.bn : me.data.en })}
      place={d(me.data.village)}
      hubLine={t("farmer.hubLive", { name: d(hub.name), opens: d(hub.opens), closes: d(hub.closes) })}
      crops={prices.data}
    />
  );
}

// A crop with no price yet (the market data is not loaded) has null prices and no history.
function Home({ greeting, place, hubLine, crops, directions }) {
  const { t, lang, money } = useLang();
  const [selected, setSelected] = useState("tomato");
  const crop = crops.find((c) => c.id === selected) ?? crops[0];
  if (!crop)
    return (
      <AppShell role="farmer" narrow>
        <h1 className="font-display text-2xl font-semibold text-ink">{greeting}</h1>
        <p className="mt-3 text-ink-3">{t("farmer.noPrice")}</p>
      </AppShell>
    );
  const priced = crop.fairPrice != null;
  const hold = crop.advice === "hold";
  const hasChart = crop.history.length > 0 && crop.forecast.length > 0;

  return (
    <AppShell role="farmer" narrow next={{ to: "/hub", label: t("demo.step2") }}>
      <h1 className="font-display text-2xl font-semibold text-ink">{greeting}</h1>
      <p className="mt-0.5 flex items-center gap-1 text-sm text-ink-3">
        <MapPin size={14} aria-hidden="true" /> {place}
      </p>

      <Segmented
        label={t("hub.crop")}
        className="mt-5 w-full [&>button]:flex-1"
        value={selected}
        onChange={setSelected}
        options={crops.map((c) => ({ value: c.id, label: lang === "bn" ? c.bn : c.en }))}
      />

      <div className="mt-6">
        <div className="text-sm text-ink-3">{t("farmer.fairToday")}</div>
        {priced ? (
          <Money value={crop.fairPrice} unit className="block text-7xl leading-none text-field" />
        ) : (
          <p className="font-display text-3xl font-semibold text-ink-2">{t("farmer.noPrice")}</p>
        )}
        {priced && crop.paikarOffer != null && (
          <p className="mt-3 text-[15px] text-ink-2">
            {t("farmer.paikarOffer")} {money(crop.paikarOffer)}.{" "}
            <mark className="rounded-[3px] bg-mustard-tint px-1 font-medium text-ink">
              {t("farmer.gain", { x: money(crop.fairPrice - crop.paikarOffer) })}
            </mark>
          </p>
        )}
      </div>

      {crop.advice && (
        <div className={`mt-5 rounded-md border-l-4 px-4 py-3 ${hold ? "border-mustard bg-mustard-tint" : "border-field bg-leaf"}`}>
          <div className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
            {hold ? <TrendingUp size={18} aria-hidden="true" /> : <TrendingDown size={18} aria-hidden="true" />}
            {t(`advice.${crop.advice}`)}
          </div>
          <p className="mt-0.5 text-[15px] text-ink-2">{t(`advice.${crop.id}`)}</p>
        </div>
      )}

      <Section title={t("farmer.forecast")} aside={lang === "bn" ? crop.bn : crop.en}>
        {hasChart ? (
          <>
            <Suspense fallback={<div className="h-52 w-full" />}>
              <ForecastChart crop={crop} />
            </Suspense>
            <p className="mt-3 text-xs text-ink-3">{t("farmer.source")}</p>
          </>
        ) : (
          <p className="text-[15px] text-ink-3">{t("farmer.noForecast")}</p>
        )}
      </Section>

      <Section title={t("farmer.nearestHub")}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] text-ink">{hubLine}</p>
          {directions && (
            <Button
              as="a"
              href="https://www.openstreetmap.org/?mlat=23.937&mlon=90.035#map=15/23.937/90.035"
              target="_blank"
              rel="noreferrer"
              variant="secondary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
            >
              <Navigation size={14} aria-hidden="true" /> {t("farmer.directions")}
            </Button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {crops
            .filter((c) => c.id !== crop.id && c.fairPrice != null)
            .map((c) => (
              <Stamp key={c.id} variant="plain">
                {lang === "bn" ? c.bn : c.en} {money(c.fairPrice)}
                {t("perKg")}
              </Stamp>
            ))}
        </div>
      </Section>
    </AppShell>
  );
}
