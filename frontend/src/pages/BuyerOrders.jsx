import AppShell from "../components/AppShell";
import Pending from "../components/Pending";
import { CropIcon } from "../components/ProduceArt";
import { GradeMark, Money, Section, Stamp } from "../components/ui";
import crops from "../demo/crops.json";
import market from "../demo/market.json";
import { useLang } from "../i18n";
import { useDemo } from "../lib/demo";
import { Link } from "../lib/nav";
import { stateVariant } from "../lib/orders";
import { useLive } from "../lib/useLive";

const { order } = market;
const demoOrders = [{ ...order, totalPoisha: order.split.totalPoisha, state: "in_transit", date: "Dec 3" }];

export default function BuyerOrders() {
  const demo = useDemo();
  const live = useLive(demo ? null : "/orders");
  const orders = demo ? demoOrders : live.data;
  return (
    <AppShell role="buyer" narrow>
      {orders ? <Orders orders={orders} /> : <Pending error={live.error} onRetry={live.reload} />}
    </AppShell>
  );
}

function Orders({ orders }) {
  const { t, lang, num, day } = useLang();
  const cropName = (id) => {
    const c = crops.find((x) => x.id === id);
    return c ? (lang === "bn" ? c.bn : c.en) : id;
  };
  return (
    <>
      <h1 className="font-display text-2xl font-semibold text-ink">{t("orders.title")}</h1>
      <Section>
        {orders.length === 0 && (
          <p className="text-[15px] text-ink-3">
            {t("orders.empty")}{" "}
            <Link to="/buyer" className="text-field underline underline-offset-2">{t("order.backCatalogue")}</Link>
          </p>
        )}
        <ul className="divide-y divide-line">
          {orders.map((o) => (
            <li key={o.id}>
              <Link to={`/buyer/orders/${o.id}`} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-3 py-3 hover:bg-mustard-tint">
                <CropIcon crop={o.crop} size={44} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">{cropName(o.crop)}</span>
                    <GradeMark grade={o.grade} />
                  </div>
                  <div className="text-[13px] text-ink-3">
                    {o.id}, {day(o.date)}, {num(o.kg)} {t("kg")}
                  </div>
                  <Stamp variant={stateVariant[o.state]} className="mt-1">{t(`order.state.${o.state}`)}</Stamp>
                </div>
                <Money value={o.totalPoisha / 100} className="block text-xl text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
