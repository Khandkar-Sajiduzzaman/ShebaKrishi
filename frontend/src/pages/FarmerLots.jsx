import AppShell from "../components/AppShell";
import Pending from "../components/Pending";
import { CropIcon } from "../components/ProduceArt";
import { GradeMark, Money, Section, Stamp } from "../components/ui";
import crops from "../demo/crops.json";
import market from "../demo/market.json";
import { useLang } from "../i18n";
import { useDemo } from "../lib/demo";
import { useLive } from "../lib/useLive";

const statusVariant = { paid: "field", inOrder: "river", graded: "mustard", waiting: "plain", withdrawn: "plain" };

export default function FarmerLots() {
  const { t } = useLang();
  const demo = useDemo();
  const live = useLive(demo ? null : "/farmers/me/lots");
  const lots = demo ? market.farmerLots : live.data;
  return (
    <AppShell role="farmer" narrow next={{ to: "/hub", label: t("demo.step2") }}>
      {lots ? <Lots lots={lots} /> : <Pending error={live.error} onRetry={live.reload} />}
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

  return (
    <>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("lots.title")}</h1>

      <div className="mt-5">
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
      </div>

      <Section>
        {lots.length === 0 && <p className="text-[15px] text-ink-3">{t("lots.empty")}</p>}
        <ul className="divide-y divide-line">
          {lots.map((l) => (
            <li key={l.id} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-3 py-3">
              <CropIcon crop={l.crop} size={44} />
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
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
