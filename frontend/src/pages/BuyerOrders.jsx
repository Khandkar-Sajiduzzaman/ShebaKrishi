import AppShell from "../components/AppShell";
import PageHead from "../components/PageHead";
import Pending from "../components/Pending";
import { CropHeap, CropIcon } from "../components/ProduceArt";
import { Button, Card, GradeMark, lean, Money, Stamp } from "../components/ui";
import crops from "../lib/crops";
import { useLang } from "../i18n";
import { Link } from "react-router-dom";
import { stateVariant } from "../lib/orders";
import { useLive } from "../lib/useLive";

export default function BuyerOrders() {
  const live = useLive("/orders");
  const orders = live.data;
  return (
    <AppShell role="buyer" narrow>
      {orders ? <Orders orders={orders} /> : <><PageHead scene="buyer" /><Pending error={live.error} onRetry={live.reload} /></>}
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
      <PageHead scene="buyer">
        <h1 className="font-display text-3xl font-semibold">{t("orders.title")}</h1>
      </PageHead>
      {orders.length === 0 && (
        <Card className="p-6 text-center">
          <CropHeap />
          <p className="text-lg text-ink-2">{t("orders.empty")}</p>
          <Button as={Link} to="/buyer" size="lg" className="mt-4 w-full">{t("order.backCatalogue")}</Button>
        </Card>
      )}
      <ul className="space-y-3">
        {orders.map((o, i) => (
          <li key={o.id} style={{ "--i": i }} className="stand">
            <Card className="lean" {...lean}>
              <Link to={`/buyer/orders/${o.id}`} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-4 rounded-2xl p-4">
                <CropIcon crop={o.crop} size={72} />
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
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
