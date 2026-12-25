import { Banknote, Scale, ShoppingBasket } from "lucide-react";
import AppShell from "../components/AppShell";
import PageHead from "../components/PageHead";
import Pending from "../components/Pending";
import { CropIcon } from "../components/ProduceArt";
import SpeakButton from "../components/SpeakButton";
import { Notes } from "../components/Taka";
import { GradeMark, Money, Section, Stamp } from "../components/ui";
import crops from "../lib/crops";
import { useLang } from "../i18n";
import { useLive } from "../lib/useLive";
import { cn } from "../lib/utils";

const statusVariant = { paid: "field", inOrder: "river", graded: "mustard", waiting: "plain", withdrawn: "plain" };

// A lot's journey as three pictures: weighed and graded, bought, paid. `steps` = how many are done.
const journey = [Scale, ShoppingBasket, Banknote];
const steps = { graded: 1, waiting: 1, inOrder: 2, paid: 3, withdrawn: 0 };

export default function FarmerLots() {
  const live = useLive("/farmers/me/lots");
  const lots = live.data;
  return (
    <AppShell role="farmer" narrow>
      {lots ? <Lots lots={lots} /> : <><PageHead scene="farmer" /><Pending error={live.error} onRetry={live.reload} /></>}
    </AppShell>
  );
}

// From the server a lot has price and paikar = null until a price is set: those lots show "Waiting for the hub's price".
function Lots({ lots }) {
  const { t, lang, num, money, day } = useLang();
  const priced = lots.filter((l) => l.price != null);
  const total = (status) => priced.filter((l) => l.status === status).reduce((s, l) => s + l.kg * l.price, 0);
  const onTheWay = total("inOrder");
  const extra = priced.filter((l) => l.status === "paid").filter((l) => l.paikar != null).reduce((s, l) => s + l.kg * (l.price - l.paikar), 0);
  const cropName = (id) => {
    const c = crops.find((x) => x.id === id);
    return c ? (lang === "bn" ? c.bn : c.en) : id;
  };

  const spokenLot = (l) =>
    [
      t("speak.lot", { crop: cropName(l.crop), kg: num(l.kg), status: t(`lots.status.${l.status}`) }),
      l.price == null ? `${t("lots.pricePending")}.` : t("speak.taka", { x: num(l.kg * l.price) }),
    ].join(" ");
  const spokenTotal = [
    priced.length ? t("speak.paid", { x: num(total("paid")) }) : `${t(lots.length ? "lots.pricePending" : "lots.empty")}.`,
    onTheWay > 0 && t("speak.onTheWay", { x: num(onTheWay) }),
  ].filter(Boolean).join(" ");

  return (
    <>
      <PageHead scene="farmer">
        <h1 className="font-display text-3xl font-semibold">{t("lots.title")}</h1>
      </PageHead>

      <div>
        <div className="text-sm text-ink-3">{t("lots.month")}</div>
        {priced.length ? (
          <>
            <Money value={total("paid")} className="block text-6xl leading-none text-ink" />
            {extra > 0 && (
              <p className="mt-3">
                <mark className="rounded-[3px] bg-mustard-tint px-1.5 py-0.5 text-[15px] font-medium text-ink">
                  {t("lots.extra", { x: money(extra) })}
                </mark>
              </p>
            )}
            {onTheWay > 0 && <p className="mt-2 text-[15px] text-ink-2">{t("lots.onTheWay", { x: money(onTheWay) })}</p>}
          </>
        ) : (
          <p className="font-display text-3xl font-semibold text-ink-2">{t("lots.pricePending")}</p>
        )}
        <Notes amount={total("paid")} className="mt-4" />
      </div>
      <SpeakButton wide text={spokenTotal} className="mt-5" />

      <Section>
        {lots.length === 0 && <p className="text-[15px] text-ink-3">{t("lots.empty")}</p>}
        <ul className="space-y-3">
          {lots.map((l, i) => (
            <li key={l.id} className="row-in grid grid-cols-[4rem_1fr_auto] items-center gap-3 rounded-2xl border border-line/80 bg-white p-3 shadow-soft" style={{ "--i": i }}>
              <CropIcon crop={l.crop} size={64} />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink">{cropName(l.crop)}</span>
                  <GradeMark grade={l.grade} />
                </div>
                <div className="text-[13px] text-ink-3">
                  {day(l.date)}, {num(l.kg)} {t("kg")}
                  {l.price != null && <> × {money(l.price)}</>}
                </div>
                <Stamp variant={statusVariant[l.status] ?? "plain"} className="mt-1">
                  {t(`lots.status.${l.status}`)}
                </Stamp>
              </div>
              <div className="text-right">
                {l.price == null ? (
                  <span className="text-[13px] text-ink-3">{t("lots.pricePending")}</span>
                ) : (
                  <>
                    <Money value={l.kg * l.price} className="block text-xl text-ink" />
                    {l.paikar != null && <span className="text-[13px] text-mustard-ink">+{money(l.kg * (l.price - l.paikar))}</span>}
                  </>
                )}
              </div>
              <div className="col-span-3 flex items-center gap-2 border-t border-line pt-3">
                <Journey done={steps[l.status] ?? 0} />
                <SpeakButton text={spokenLot(l)} about={cropName(l.crop)} />
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

function Journey({ done }) {
  return (
    <div className="flex flex-1 items-center" aria-hidden="true">
      {journey.map((Icon, i) => (
        <span key={i} className={cn("flex items-center", i > 0 && "flex-1")}>
          {i > 0 && <span className={cn("h-1 flex-1", i < done ? "bg-field" : "bg-line")} />}
          <span className={cn("grid h-11 w-11 place-items-center rounded-full", i < done ? "bg-field text-white" : "bg-paper-2 text-ink-3", i === done - 1 && done < 3 && "bob")}>
            <Icon size={22} />
          </span>
        </span>
      ))}
    </div>
  );
}
