import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Clock, DoorClosed, DoorOpen, Frown, HandCoins, Hourglass, MapPin, Scale, Smile, TrendingUp, Truck, Warehouse } from "lucide-react";
import AppShell from "../components/AppShell";
import Pending from "../components/Pending";
import { CropIcon } from "../components/ProduceArt";
import ProduceStage from "../components/ProduceStage";
import SellCard from "../components/SellCard";
import SpeakButton from "../components/SpeakButton";
import { CoinPile, Notes } from "../components/Taka";
import { Money, Section } from "../components/ui";
import { useLang } from "../i18n";
import { clock12, isOpen } from "../lib/hubTime";
import { say } from "../lib/speak";
import { useLive } from "../lib/useLive";
import { cn } from "../lib/utils";

const ForecastChart = lazy(() => import("../components/ForecastChart"));

export default function FarmerHome() {
  const me = useLive("/farmers/me");
  const prices = useLive(me.data ? `/crops?hub=${me.data.hub.id}` : null);
  return (
    <AppShell role="farmer" narrow>
      {me.data && prices.data ? (
        <Prices me={me.data} crops={prices.data} />
      ) : (
        <Pending error={me.error ?? prices.error} onRetry={() => (me.reload(), prices.reload())} />
      )}
    </AppShell>
  );
}

function Prices({ me, crops }) {
  const { t, lang, num, d, time } = useLang();
  const [selected, setSelected] = useState(null);
  const selling = useLive("/farmers/me/sell-requests");
  const [changed, setChanged] = useState({}); // crop -> kg (null = cancelled), on top of what the server first sent
  const crop = crops.find((c) => c.id === selected) ?? crops.find((c) => c.fairPrice != null) ?? crops[0];
  const { hub } = me;
  const open = isOpen(hub.opens, hub.closes);
  const hours = { opens: time(clock12(hub.opens)), closes: time(clock12(hub.closes)) };
  const hubLine = t("farmer.hubLive", { name: d(hub.name), ...hours });
  const nameOf = (c) => (lang === "bn" ? c.bn : c.en);
  const gainOf = (c) => (c.fairPrice != null && c.paikarOffer != null ? c.fairPrice - c.paikarOffer : 0);

  // Three days ahead is as long as ripe tomato, mango or papaya can wait.
  const soon = (c) => {
    const f = c.forecast.slice(0, 3);
    return f.length > 0 && t("farmer.soon", { n: num(f.length), low: num(Math.round(f.at(-1).low)), high: num(Math.round(f.at(-1).high)) });
  };

  // Everything the screen shows about a crop, as sentences.
  const spoken = (c) =>
    [
      `${nameOf(c)}.`,
      c.fairPrice == null ? `${t("farmer.noPrice")}.` : t("speak.price", { x: num(c.fairPrice) }),
      c.paikarOffer != null && t("speak.paikar", { x: num(c.paikarOffer) }),
      gainOf(c) > 0 && t("speak.gain", { x: num(gainOf(c)) }),
      c.advice && `${t(`advice.${c.advice}`)}. ${t(`advice.${c.id}`)}`,
      soon(c),
      t(open ? "speak.hubOpen" : "speak.hubClosed", { opens: time(clock12(hub.opens)) }),
    ]
      .filter(Boolean)
      .join(" ");

  return (
    <>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("farmer.helloName", { name: lang === "bn" ? me.bn : me.en })}</h1>
      <p className="mt-0.5 flex items-center gap-1 text-sm text-ink-3">
        <MapPin size={14} aria-hidden="true" />
        {d(me.village)}
      </p>

      {!crop ? (
        <p className="mt-6 text-lg text-ink-2">{t("farmer.noPrice")}</p>
      ) : (
        <>
          <div role="group" aria-label={t("hub.crop")} className="mt-5 grid grid-cols-4 gap-2">
            {crops.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === crop.id}
                onClick={() => {
                  setSelected(c.id);
                  say(spoken(c), lang);
                }}
                className={cn(
                  "crop-tile flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 bg-white px-1 py-2 text-[15px] font-medium",
                  c.id === crop.id ? "border-field text-field shadow-lift" : "border-line text-ink-2"
                )}
              >
                <span aria-hidden="true"><CropIcon crop={c.id} size={48} /></span>
                {nameOf(c)}
              </button>
            ))}
          </div>

          <SpeakButton wide text={spoken(crop)} about={nameOf(crop)} className="mt-4" />
          <CropCard key={crop.id} crop={crop} gain={gainOf(crop)} />
          {crop.advice && <Advice crop={crop} />}
          <SellCard
            key={`sell-${crop.id}`}
            crop={crop.id}
            name={nameOf(crop)}
            live={selling}
            kg={crop.id in changed ? changed[crop.id] : selling.data?.find((r) => r.crop === crop.id)?.kg ?? null}
            hours={hours}
            onChange={(kg) => setChanged((c) => ({ ...c, [crop.id]: kg }))}
          />

          <Section title={t("farmer.forecast")}>
            {crop.history.length > 0 && crop.forecast.length > 0 ? (
              <>
                <p className="mb-3 text-lg font-medium text-ink">{soon(crop)}</p>
                <NearView fallback={<div className="skeleton h-52 rounded-xl" />}>
                  <ForecastChart crop={crop} />
                </NearView>
                <p className="mt-2 text-[13px] text-ink-3">{t("farmer.source")}</p>
              </>
            ) : (
              <p className="text-[15px] text-ink-3">{t("farmer.noForecast")}</p>
            )}
          </Section>
        </>
      )}

      <Section title={t("farmer.nearestHub")}>
        <div className={cn("flex items-center gap-4 rounded-2xl border-2 p-4", open ? "border-field bg-leaf" : "border-khata/40 bg-khata-tint")}>
          <span className={cn("grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-white", open ? "bg-field" : "bg-khata")}>
            {open ? <DoorOpen size={36} aria-hidden="true" /> : <DoorClosed size={36} aria-hidden="true" />}
          </span>
          <div>
            <p className={cn("font-display text-2xl font-semibold", open ? "text-field" : "text-khata")}>{t(open ? "farmer.openNow" : "farmer.closedNow")}</p>
            <p className="flex items-start gap-1.5 text-[15px] text-ink-2">
              <Clock size={16} className="mt-1 shrink-0" aria-hidden="true" />
              <span>{hubLine}</span>
            </p>
          </div>
        </div>
      </Section>
    </>
  );
}

// The chart library is over 100 kB, so it is fetched only when the farmer scrolls towards the chart.
function NearView({ fallback, children }) {
  const ref = useRef(null);
  const [near, setNear] = useState(!("IntersectionObserver" in window));
  useEffect(() => {
    if (near) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "200px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return <div ref={ref}>{near ? <Suspense fallback={fallback}>{children}</Suspense> : fallback}</div>;
}

// The price three ways: a figure, the notes you would be handed, and two piles of coins to compare.
function CropCard({ crop, gain }) {
  const { t, num, money } = useLang();
  const max = Math.max(crop.fairPrice ?? 0, crop.paikarOffer ?? 0);
  return (
    <div className="turn-in mt-4 rounded-3xl border border-line/80 bg-white p-4 shadow-lift">
      <div className="flex items-center gap-2">
        <ProduceStage crop={crop.id} size={150} className="h-[150px] w-[150px] shrink-0" />
        <div className="min-w-0">
          <div className="text-[15px] text-ink-2">{t("farmer.fairToday")}</div>
          {crop.fairPrice != null ? (
            <>
              <Money value={crop.fairPrice} className="block text-7xl leading-none text-field" />
              <span className="mt-1 flex items-center gap-1.5 text-lg font-medium text-ink-2">
                <Scale size={22} aria-hidden="true" />
                {num(1)} {t("kg")}
              </span>
            </>
          ) : (
            <p className="font-display text-2xl font-semibold text-ink-2">{t("farmer.noPrice")}</p>
          )}
        </div>
      </div>
      {crop.fairPrice != null && <Notes amount={crop.fairPrice} className="mt-3 justify-center" />}
      {crop.fairPrice != null && crop.paikarOffer != null && (
        <div className="mt-5 border-t border-line pt-4">
          <div className="grid grid-cols-2 items-end">
            <Pile icon={Warehouse} face={gain > 0 ? Smile : null} label={t("role.hubShort")} value={crop.fairPrice} max={max} />
            <Pile icon={Truck} face={gain > 0 ? Frown : null} label={`${t("farmer.paikarOffer")} ${money(crop.paikarOffer)}`} value={crop.paikarOffer} max={max} tone="grey" />
          </div>
          {gain > 0 && (
            <p className="mt-4 text-center">
              <mark className="rounded-md bg-mustard-tint px-2 py-1 text-lg font-semibold text-ink">{t("farmer.gain", { x: money(gain) })}</mark>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Pile({ icon: Icon, face: Face, label, value, max, tone }) {
  const good = tone !== "grey";
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      {Face && <Face size={34} className={cn("bob", good ? "text-field" : "text-khata")} aria-hidden="true" />}
      <CoinPile value={value} max={max} tone={tone} />
      <span className={cn("flex items-center gap-1.5 text-[15px] font-medium", good ? "text-field" : "text-ink-2")}>
        <Icon size={20} aria-hidden="true" />
        {label}
      </span>
    </div>
  );
}

function Advice({ crop }) {
  const { t } = useLang();
  const hold = crop.advice === "hold";
  const Sign = hold ? Hourglass : HandCoins;
  return (
    <div className={cn("mt-4 flex items-center gap-4 rounded-2xl border-2 p-4", hold ? "border-mustard bg-mustard-tint" : "border-field bg-leaf")}>
      <span className={cn("grid h-20 w-20 shrink-0 place-items-center rounded-full", hold ? "bg-mustard text-ink" : "bg-field text-white")}>
        <Sign size={42} className={hold ? "hourglass" : "bob"} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-display text-2xl font-semibold leading-tight text-ink">
          <span>{t(`advice.${crop.advice}`)}</span>
          {hold && <TrendingUp size={24} className="shrink-0" aria-hidden="true" />}
        </p>
        <p className="mt-1 text-[15px] text-ink-2">{t(`advice.${crop.id}`)}</p>
      </div>
    </div>
  );
}
