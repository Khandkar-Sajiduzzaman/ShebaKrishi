import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import { CropIcon } from "../components/ProduceArt";
import { Button, Card, GradeMark, Money, Section, Stamp } from "../components/ui";
import { useLang } from "../i18n";
import { useDemo } from "../lib/demo";
import { Link } from "../lib/nav";
import { explainOrderError, newIdempotencyKey, placeOrder } from "../lib/orders";
import { useBuyerToken } from "../lib/useBuyerToken";
import { useOffers } from "../lib/useOffers";
import { qtyOk } from "../lib/utils";
import crops from "../demo/crops.json";

const floor10 = (n) => Math.floor(n / 10) * 10;

// /buyer/orders/new?crop=tomato&grade=A&kg=200 : check the lot, place the order, see where the money goes.
export default function PlaceOrder() {
  const { t, num, lang } = useLang();
  const [params] = useSearchParams();
  const crop = params.get("crop") ?? "";
  const grade = params.get("grade") ?? "";
  const token = useBuyerToken();
  const demo = useDemo();
  const { offers, status, reload } = useOffers({ crop, grade });
  const offer = offers.find((o) => o.crop === crop && o.grade === grade);

  const [kg, setKg] = useState(params.get("kg") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [order, setOrder] = useState(null);
  const keyRef = useRef(null); // one Idempotency-Key per attempt: kept for retries, dropped when kg or the price changes or the order succeeds

  const editKg = (value) => {
    setKg(value);
    setError(null);
    keyRef.current = null;
  };

  const maxKg = offer ? floor10(offer.kg) : 0; // shortcut: under 10 kg left shows the 10-to-0 message, fine until stock is that thin
  const kgBad = !offer || !qtyOk(kg, maxKg);
  const canPlace = !!offer && offer.price != null && !kgBad && !busy;

  const submit = async (e) => {
    e.preventDefault();
    if (!canPlace) return;
    keyRef.current ??= newIdempotencyKey();
    setBusy(true);
    setError(null);
    try {
      setOrder(await placeOrder({ crop, grade, kg: Number(kg), token, idempotencyKey: keyRef.current, demo }));
      keyRef.current = null;
    } catch (err) {
      setError(err);
      if (err.code === "insufficient_supply" || err.code === "price_changed") reload(); // show the fresh stock or price
      if (err.code === "price_changed") keyRef.current = null; // the server stored this key with the old price
    } finally {
      setBusy(false);
    }
  };

  if (order) return <Placed order={order} />;

  const c = crops.find((x) => x.id === crop);
  const left = floor10(error?.details?.availableKg ?? 0);
  return (
    <AppShell role="buyer" narrow>
      <h1 className="font-display text-3xl font-semibold text-ink">{t("order.confirmTitle")}</h1>
      <p className="text-[15px] text-ink-2">{t("order.intro")}</p>

      {!offer ? (
        <div className="mt-6" aria-live="polite">
          {status === "loading" ? (
            <p className="text-[15px] text-ink-2">{t("offers.loading")}</p>
          ) : (
            <>
              <p className="text-[15px] text-ink">{status === "error" ? t("offers.error") : t("order.notFound")}</p>
              {status === "error" ? (
                <Button className="mt-3" variant="secondary" onClick={reload}>{t("offers.retry")}</Button>
              ) : (
                <Button as={Link} to="/buyer" className="mt-3" variant="secondary">{t("order.backCatalogue")}</Button>
              )}
            </>
          )}
        </div>
      ) : (
        <form onSubmit={submit} noValidate aria-busy={busy} className="mt-6">
          <Card className="p-5">
            <div className="flex items-center gap-3 border-b border-dashed border-line pb-3">
              <CropIcon crop={offer.crop} size={44} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-lg font-semibold text-ink">{c ? (lang === "bn" ? c.bn : c.en) : offer.crop}</span>
                  <GradeMark grade={offer.grade} />
                </div>
                <div className="text-[13px] text-ink-3">{t("order.available", { kg: num(offer.kg) })}</div>
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="order-kg" className="text-[15px] font-medium text-ink">{t("order.kgLabel")}</label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="order-kg"
                  type="number"
                  inputMode="numeric"
                  min="10"
                  max={maxKg}
                  step="10"
                  value={kg}
                  onChange={(e) => editKg(e.target.value)}
                  aria-invalid={kgBad}
                  aria-describedby="order-kg-help"
                  className="h-10 w-28 rounded-md border border-line bg-white px-2 text-right text-[15px] focus:outline-2 focus:outline-field"
                />
                <span className="text-sm text-ink-3">{t("kg")}</span>
              </div>
              <p id="order-kg-help" aria-live="polite" className={`mt-1 text-[13px] ${kgBad ? "text-khata" : "text-ink-3"}`}>
                {t("order.kgHelp", { max: num(maxKg) })}
              </p>
            </div>

            <dl className="mt-3 divide-y divide-line text-[15px]">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-ink-2">{t("order.summary")}</dt>
                <dd className="text-ink-3">
                  {offer.price == null ? (
                    t("offers.noPrice")
                  ) : (
                    <>
                      {num(Number(kg) || 0)} {t("kg")} × <Money value={offer.price} unit className="text-base text-ink" />
                    </>
                  )}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 py-3">
                <dt className="font-medium text-ink">{t("order.estTotal")}</dt>
                <dd>
                  {offer.price != null && !kgBad ? (
                    <Money value={Math.round(Number(kg) * offer.price * 100) / 100} className="text-3xl text-ink" />
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
            </dl>

            <div aria-live="polite" className="empty:hidden">
              {error && (
                <div className="mt-2 rounded-[4px] bg-khata-tint px-3 py-2 text-[15px] text-khata">
                  <p>{explainOrderError(error, t, num)}</p>
                  {error.code === "insufficient_supply" && left >= 10 && (
                    <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={() => editKg(String(left))}>
                      {t("order.takeAvailable", { kg: num(left) })}
                    </Button>
                  )}
                </div>
              )}
            </div>

            <Button type="submit" className="mt-5 w-full" disabled={!canPlace}>
              {busy ? t("order.placing") : t("order.place")}
            </Button>
          </Card>
        </form>
      )}
    </AppShell>
  );
}

// Poisha (1/100 taka) from the server, shown as taka with the existing Money style.
const fromPoisha = (poisha) => poisha / 100;

function Placed({ order }) {
  const { t, num, lang, d, grade } = useLang();
  const c = crops.find((x) => x.id === order.crop);
  const s = order.split;
  const pool = order.pool ?? [];
  const rows = [
    ["order.toFarmers", s.farmersPoisha],
    ["order.toHubs", s.hubPoisha],
    ["order.toDelivery", s.deliveryPoisha],
    ["order.toPlatform", s.platformPoisha],
  ];
  return (
    <AppShell role="buyer" narrow next={{ to: `/buyer/orders/${order.id}`, label: t("order.track") }}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold text-ink">{t("order.placedTitle", { id: order.id })}</h1>
        <Stamp variant="river">{t(`order.state.${order.state}`)}</Stamp>
      </div>
      <p className="text-[15px] text-ink-2">
        {num(order.kg)} {t("kg")} · {c ? (lang === "bn" ? c.bn : c.en) : order.crop} {grade(order.grade)}
      </p>

      <Card className="mt-6 p-5" aria-live="polite">
        <div className="flex items-baseline justify-between border-b border-dashed border-line pb-3">
          <span className="font-display text-lg font-semibold text-ink">{t("order.splitTitle")}</span>
        </div>
        <dl className="divide-y divide-line text-[15px]">
          {rows.map(([key, poisha]) => (
            <div key={key} className="flex justify-between gap-3 py-2.5">
              <dt className="text-ink">{t(key)}</dt>
              <dd className="tabular-nums"><Money value={fromPoisha(poisha)} className="text-base text-ink" /></dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-3 py-3">
            <dt className="font-medium text-ink">{t("order.youPay")}</dt>
            <dd>
              <Money value={fromPoisha(s.totalPoisha)} className="text-3xl text-ink" />
            </dd>
          </div>
        </dl>
      </Card>

      <Section title={t("order.poolTitle", { n: num(pool.length) })}>
        <table className="w-full text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-ink-3">
              <th className="pb-1 font-normal">{t("order.farmer")}</th>
              <th className="pb-1 font-normal">{t("order.hub")}</th>
              <th className="pb-1 text-right font-normal">{t("kg")}</th>
              <th className="pb-1 text-right font-normal">{t("order.lot")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pool.map((p, i) => (
              <tr key={p.lot ?? i}>
                <td className="py-2 text-ink">{d(p.farmer)}</td>
                <td className="py-2 text-ink-2">{d((p.hub ?? "").replace(" Hub", ""))}</td>
                <td className="py-2 text-right tabular-nums">{num(p.kg)}</td>
                <td className="py-2 text-right text-ink-3">{p.lot}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <div className="mt-6 flex flex-wrap gap-3">
        <Button as={Link} to={`/buyer/orders/${order.id}`}>{t("order.track")}</Button>
        <Button as={Link} to="/buyer" variant="secondary">{t("order.backCatalogue")}</Button>
      </div>
    </AppShell>
  );
}
