import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import AppShell from "../components/AppShell";
import PageHead from "../components/PageHead";
import Sheet from "../components/Sheet";
import { CropIcon } from "../components/ProduceArt";
import { Button, Card, GradeMark, lean, Money, Segmented } from "../components/ui";
import { useLang } from "../i18n";
import { freshness, useOffers } from "../lib/useOffers";
import { qtyOk } from "../lib/utils";
import crops from "../lib/crops";

const cropOf = (id) => crops.find((c) => c.id === id);
const startQty = (o) => Math.min(50, Math.floor(o.kg / 10) * 10);
const floor10 = (n) => Math.floor(n / 10) * 10;

export default function BuyerCatalogue() {
  const { t, lang, num } = useLang();
  const navigate = useNavigate();
  const [cropFilter, setCropFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [qty, setQty] = useState({}); // what the buyer typed, by offer id; untouched rows use startQty
  const [notice, setNotice] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { offers, status, reload } = useOffers({
    crop: cropFilter === "all" ? undefined : cropFilter,
    grade: gradeFilter === "all" ? undefined : gradeFilter,
  });
  const qtyOf = (o) => qty[o.id] ?? startQty(o);

  const order = (o) => {
    const max = floor10(o.kg);
    if (!qtyOk(qtyOf(o), max)) setNotice({ id: o.id, text: t("buyer.qtyErr", { max: num(max) }), error: true });
    else navigate(`/buyer/orders/new?crop=${o.crop}&grade=${o.grade}&kg=${qtyOf(o)}`);
  };

  const cropName = (c) => (lang === "bn" ? c.bn : c.en);
  const cropOptions = [{ value: "all", label: t("buyer.allProduce") }, ...crops.map((c) => ({ value: c.id, label: cropName(c) }))];
  const gradeOptions = [
    { value: "all", label: t("buyer.anyGrade") },
    { value: "A", label: t("buyer.gradeA") },
    { value: "B", label: t("buyer.gradeB") },
  ];
  const activeFilters = (cropFilter !== "all") + (gradeFilter !== "all");

  return (
    <AppShell role="buyer">
      <PageHead scene="buyer">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">{t("buyer.title")}</h1>
        <p className="text-[15px]">{t("buyer.sub")}</p>
      </PageHead>
      <div>
        {/* From md up the filters sit inline; on a phone they open in a bottom sheet. */}
        <div className="hidden flex-wrap gap-2 md:flex">
          <Segmented label={t("buyer.produce")} value={cropFilter} onChange={setCropFilter} options={cropOptions} />
          <Segmented label={t("buyer.grade")} value={gradeFilter} onChange={setGradeFilter} options={gradeOptions} />
        </div>
        <Button variant="secondary" className="md:hidden" onClick={() => setSheetOpen(true)}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          {t("buyer.filters")}{activeFilters > 0 && ` (${num(activeFilters)})`}
        </Button>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={t("buyer.filterLots")} description={t("buyer.filterDesc")}>
        <div className="space-y-1.5">
          <span className="text-sm font-medium text-ink-2">{t("buyer.produce")}</span>
          <Segmented label={t("buyer.produce")} className="flex flex-wrap" value={cropFilter} onChange={setCropFilter} options={cropOptions} />
        </div>
        <div className="space-y-1.5">
          <span className="text-sm font-medium text-ink-2">{t("buyer.grade")}</span>
          <Segmented label={t("buyer.grade")} className="flex w-full [&>button]:flex-1" value={gradeFilter} onChange={setGradeFilter} options={gradeOptions} />
        </div>
        <Button size="lg" className="w-full" onClick={() => setSheetOpen(false)}>
          {t(offers.length === 1 ? "buyer.showLot" : "buyer.showLots", { n: num(offers.length) })}
        </Button>
      </Sheet>

      {status === "loading" && <p aria-live="polite" className="py-8 text-[15px] text-ink-2">{t("offers.loading")}</p>}
      {status === "error" && (
        <div role="alert" className="py-8">
          <p className="text-[15px] text-khata">{t("offers.error")}</p>
          <Button className="mt-3" variant="secondary" onClick={reload}>{t("offers.retry")}</Button>
        </div>
      )}
      <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {status === "ready" && offers.map((o, i) => {
          const c = cropOf(o.crop);
          return (
            <li key={o.id} style={{ "--i": i }} className="stand">
              <Card className="lean flex h-full flex-col" {...lean}>
                <div className="stage">
                  <CropIcon crop={o.crop} size={168} />
                  {o.price != null && <div className="tag"><Money value={o.price} unit className="text-2xl text-ink" /></div>}
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-2xl font-semibold text-ink">{c ? cropName(c) : o.crop}</span>
                      <GradeMark grade={o.grade} />
                      <span className="ml-auto text-lg font-medium text-ink">{num(o.kg)} {t("kg")}</span>
                    </div>
                    <div className="text-sm text-ink-3">{freshness(o, t, num)}</div>
                    <div className="text-sm text-ink-3">
                      {t(o.hubs > 1 ? "buyer.from" : "buyer.fromOne", { f: num(o.farmers), h: num(o.hubs) })}
                    </div>
                  </div>
                  {o.price == null && <span className="text-[15px] text-ink-2">{t("offers.noPrice")}</span>}
                  <div className="mt-auto flex items-center gap-2">
                    <label className="sr-only" htmlFor={`qty-${o.id}`}>{t("qty")}</label>
                    <input
                      id={`qty-${o.id}`}
                      type="number"
                      min="10"
                      max={floor10(o.kg)}
                      step="10"
                      value={qtyOf(o)}
                      onChange={(e) => setQty({ ...qty, [o.id]: e.target.value })}
                      aria-invalid={notice?.id === o.id && notice.error}
                      aria-describedby={`note-${o.id}`}
                      className="h-11 w-24 rounded-xl border border-line bg-white px-2 text-right text-base focus:outline-2 focus:outline-field"
                    />
                    <span className="text-sm text-ink-3">{t("kg")}</span>
                    <Button className="ml-auto flex-1" onClick={() => order(o)} disabled={o.price == null}>{t("buyer.orderBtn")}</Button>
                  </div>
                  <p
                    id={`note-${o.id}`}
                    aria-live="polite"
                    className={`text-[13px] empty:hidden ${notice?.error ? "text-khata" : "text-ink-2"}`}
                  >
                    {notice?.id === o.id ? notice.text : ""}
                  </p>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
      {status === "ready" && offers.length === 0 && (
        <p className="py-8 text-[15px] text-ink-2">{t("buyer.empty")}</p>
      )}
    </AppShell>
  );
}
