import AppShell from "../components/AppShell";
import { CropIcon } from "../components/ProduceArt";
import { GradeMark, Money, Section, Stamp } from "../components/ui";
import { useLang } from "../i18n";
import crops from "../demo/crops.json";
import market from "../demo/market.json";

const statusVariant = { paid: "field", inOrder: "river", graded: "mustard", waiting: "plain" };

export default function FarmerLots() {
  const { t, lang, num, money, day } = useLang();
  const lots = market.farmerLots;
  const earned = lots.reduce((s, l) => s + l.kg * l.price, 0);
  const extra = lots.reduce((s, l) => s + l.kg * (l.price - l.paikar), 0);
  const cropName = (id) => {
    const c = crops.find((x) => x.id === id);
    return lang === "bn" ? c.bn : c.en;
  };

  return (
    <AppShell role="farmer" narrow sample next={{ to: "/hub", label: t("demo.step2") }}>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("lots.title")}</h1>

      <div className="mt-5">
        <div className="text-sm text-ink-3">{t("lots.month")}</div>
        <Money value={earned} className="block text-6xl leading-none text-ink" />
        <p className="mt-3">
          <mark className="rounded-[3px] bg-mustard-tint px-1.5 py-0.5 text-[15px] font-medium text-ink">
            {t("lots.extra", { x: money(extra) })}
          </mark>
        </p>
      </div>

      <Section>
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
                  {day(l.date)}, {num(l.kg)} {t("kg")} × {money(l.price)}
                </div>
                <Stamp variant={statusVariant[l.status]} className="mt-1">
                  {t(`lots.status.${l.status}`)}
                </Stamp>
              </div>
              <div className="text-right">
                <Money value={l.kg * l.price} className="block text-xl text-ink" />
                <span className="text-[13px] text-mustard-ink">+{money(l.kg * (l.price - l.paikar))}</span>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </AppShell>
  );
}
