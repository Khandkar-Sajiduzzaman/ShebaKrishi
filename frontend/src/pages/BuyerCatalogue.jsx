import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TrendingUp } from "lucide-react";
import AppShell from "../components/AppShell";
import { CropIcon } from "../components/ProduceArt";
import { Button, GradeMark, Money, Segmented } from "../components/ui";
import { useLang } from "../i18n";
import { freshness, useOffers } from "../lib/useOffers";
import { qtyOk } from "../lib/utils";
import crops from "../mock/crops.json";

const cropOf = (id) => crops.find((c) => c.id === id);
const startQty = (o) => (o.demo ? 200 : Math.min(50, Math.floor(o.kg / 10) * 10));

export default function BuyerCatalogue() {
  const { t, num } = useLang();
  const navigate = useNavigate();
  const [cropFilter, setCropFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [qty, setQty] = useState({}); // what the buyer typed, by offer id; untouched rows use startQty
  const [notice, setNotice] = useState(null);
  const { offers, status, reload } = useOffers({
    crop: cropFilter === "all" ? undefined : cropFilter,
    grade: gradeFilter === "all" ? undefined : gradeFilter,
  });
  const qtyOf = (o) => qty[o.id] ?? startQty(o);

  const order = (o) => {
    if (!qtyOk(qtyOf(o), o.kg)) setNotice({ id: o.id, text: `Enter 10 to ${o.kg} kg, in steps of 10.`, error: true });
    else navigate(`/buyer/orders/new?crop=${o.crop}&grade=${o.grade}&kg=${qtyOf(o)}`);
  };

  return (
    <AppShell role="buyer" next={{ to: "/buyer/orders/ORD-2291", label: t("demo.step4") }}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Fresh from Manikganj hubs</h1>
          <p className="text-[15px] text-ink-2">Green Bowl Restaurant, Banani. Order by 8 AM for delivery before 1 PM.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented
            label="Produce"
            value={cropFilter}
            onChange={setCropFilter}
            options={[{ value: "all", label: "All produce" }, ...crops.map((c) => ({ value: c.id, label: c.en }))]}
          />
          <Segmented
            label="Grade"
            value={gradeFilter}
            onChange={setGradeFilter}
            options={[
              { value: "all", label: "Any grade" },
              { value: "A", label: "Grade A" },
              { value: "B", label: "Grade B" },
            ]}
          />
        </div>
      </div>

      <p className="mt-5 flex items-start gap-2 rounded-md border-l-4 border-river bg-river-tint px-4 py-3 text-[15px] text-ink">
        <TrendingUp size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Tomato prices are forecast to rise about 11% by Dec 10. A 3-day standing order at today's price would save about ৳900 on
          your usual 200 kg a day.
        </span>
      </p>

      <div className="mt-6 hidden grid-cols-[2.2fr_1.4fr_1.2fr_1.6fr] gap-4 border-b border-line pb-2 text-[13px] text-ink-3 md:grid">
        <span>Produce</span>
        <span>Available</span>
        <span>Your price</span>
        <span className="text-right">Order</span>
      </div>

      {status === "loading" && <p aria-live="polite" className="py-8 text-[15px] text-ink-2">{t("offers.loading")}</p>}
      {status === "error" && (
        <div role="alert" className="py-8">
          <p className="text-[15px] text-khata">{t("offers.error")}</p>
          <Button className="mt-3" variant="secondary" onClick={reload}>{t("offers.retry")}</Button>
        </div>
      )}
      <ul className="divide-y divide-line border-b border-line">
        {status === "ready" && offers.map((o, i) => {
          const c = cropOf(o.crop);
          const save = c && o.price != null ? c.dhakaWholesale - o.price : null;
          return (
            <li key={o.id} style={{ "--i": i }} className="row-in grid gap-3 py-4 md:grid-cols-[2.2fr_1.4fr_1.2fr_1.6fr] md:items-center md:gap-4">
              <div className="flex items-center gap-3">
                <CropIcon crop={o.crop} size={44} />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-lg font-semibold text-ink">{c?.en ?? o.crop}</span>
                    <GradeMark grade={o.grade} />
                  </div>
                  <div className="text-[13px] text-ink-3">{freshness(o, t, num)}</div>
                </div>
              </div>
              <div className="text-[15px] text-ink">
                {num(o.kg)} kg
                <div className="text-[13px] text-ink-3">
                  from {o.farmers} farmers at {o.hubs} {o.hubs > 1 ? "hubs" : "hub"}
                </div>
              </div>
              <div>
                {o.price == null ? (
                  <span className="text-[15px] text-ink-3">{t("offers.noPrice")}</span>
                ) : (
                  <Money value={o.price} unit className="text-2xl text-ink" />
                )}
                {save != null && (
                  <div className="text-[13px] text-river">
                    ৳{save} below Dhaka wholesale (৳{c.dhakaWholesale})
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 md:justify-end">
                <label className="sr-only" htmlFor={`qty-${o.id}`}>Quantity in kg</label>
                <input
                  id={`qty-${o.id}`}
                  type="number"
                  min="10"
                  max={o.kg}
                  step="10"
                  value={qtyOf(o)}
                  onChange={(e) => setQty({ ...qty, [o.id]: e.target.value })}
                  aria-invalid={notice?.id === o.id && notice.error}
                  aria-describedby={`note-${o.id}`}
                  className="h-10 w-20 rounded-md border border-line bg-white px-2 text-right text-[15px] focus:outline-2 focus:outline-field"
                />
                <span className="text-sm text-ink-3">kg</span>
                <Button onClick={() => order(o)} disabled={o.price == null}>Order</Button>
              </div>
              <p
                id={`note-${o.id}`}
                aria-live="polite"
                className={`text-[13px] md:col-span-4 md:text-right empty:hidden ${notice?.error ? "text-khata" : "text-ink-2"}`}
              >
                {notice?.id === o.id ? notice.text : ""}
              </p>
            </li>
          );
        })}
      </ul>
      {status === "ready" && offers.length === 0 && (
        <p className="py-8 text-[15px] text-ink-2">No lots match these filters today. Try another grade or all produce.</p>
      )}
    </AppShell>
  );
}
