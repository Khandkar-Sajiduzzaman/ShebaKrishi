import { useState } from "react";
import { Check, HandCoins, Minus, Pencil, Plus, ShoppingBasket, X } from "lucide-react";
import Pending from "./Pending";
import { Button } from "./ui";
import { useLang } from "../i18n";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { say } from "../lib/speak";

// Steps a farmer can tap through, so nobody has to type a number. One mon is 40 kg, drawn as one basket.
const MON = 40;
const STEPS = [10, 20, 40, 80, 120, 160, 200, 280, 400, 600, 800, 1000, 1500, 2000];

// "I want to sell" for one crop: pick an amount, tell the hub, see that the hub knows.
// `live` is useLive("/farmers/me/sell-requests"); `kg` is what the hub already knows, or null.
export default function SellCard({ crop, name, live, kg, hours, onChange }) {
  const { t, lang, num } = useLang();
  const { session, logout } = useSession();
  const [step, setStep] = useState(null); // index in STEPS while choosing, null when not
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!live.data) return <Pending error={live.error} onRetry={live.reload} />;

  const send = async (next) => {
    setBusy(true);
    setFailed(false);
    try {
      await api(`/farmers/me/sell-requests/${crop}`, { method: next ? "PUT" : "DELETE", body: next ? { kg: next } : undefined, token: session.token });
      onChange(next);
      setStep(null);
      say(next ? told(next) : t("sell.cancelled"), lang);
    } catch (err) {
      if (err.status === 401) return logout();
      setFailed(true);
      say(t("sell.error"), lang);
    } finally {
      setBusy(false);
    }
  };
  const told = (n) => `${t("sell.told", { crop: name, kg: num(n) })} ${t("sell.bring", hours)}`;
  const choose = (i) => {
    setFailed(false);
    setStep(i);
    say(t("sell.kilos", { kg: num(STEPS[i]) }), lang);
  };
  const error = failed && <p role="alert" className="mt-3 text-center text-lg font-medium text-khata">{t("sell.error")}</p>;

  if (step != null) {
    const amount = STEPS[step];
    return (
      <div role="group" aria-label={t("sell.howMuch")} className="mt-4 rounded-3xl border-2 border-field bg-white p-4 shadow-lift">
        <p className="text-center font-display text-2xl font-semibold text-ink">{t("sell.howMuch")}</p>
        <Baskets kg={amount} />
        <div className="mt-3 flex items-center justify-between gap-2">
          <Step icon={Minus} label={t("sell.less")} disabled={step === 0} onClick={() => choose(step - 1)} />
          <p aria-live="polite" className="text-center">
            <span className="block font-display text-5xl font-semibold leading-none tabular-nums text-field">{num(amount)}</span>
            <span className="text-lg font-medium text-ink-2">{t("kg")}</span>
            {amount >= MON && <span className="block text-[15px] text-ink-2">{t("sell.mon", { n: num(amount / MON) })}</span>}
          </p>
          <Step icon={Plus} label={t("sell.more")} disabled={step === STEPS.length - 1} onClick={() => choose(step + 1)} />
        </div>
        {error}
        <Button size="lg" className="mt-5 h-16 w-full rounded-2xl text-xl" disabled={busy} onClick={() => send(amount)}>
          <Check size={30} aria-hidden="true" /> {t("sell.tell")}
        </Button>
        <Button variant="ghost" size="lg" className="mt-2 w-full" disabled={busy} onClick={() => setStep(null)}>
          <X size={22} aria-hidden="true" /> {t("sell.back")}
        </Button>
      </div>
    );
  }

  if (kg == null) {
    return (
      <Button size="lg" className="mt-4 h-20 w-full rounded-2xl text-2xl" onClick={() => choose(2)}>
        <HandCoins size={38} aria-hidden="true" /> {t("sell.want")}
      </Button>
    );
  }

  return (
    <div className="mt-4 rounded-3xl border-2 border-field bg-leaf p-4">
      <div role="status" className="flex items-center gap-4">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-field text-white">
          <Check size={40} strokeWidth={3} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-xl font-semibold leading-tight text-ink">{t("sell.told", { crop: name, kg: num(kg) })}</p>
          <p className="mt-1 text-[15px] text-ink-2">{t("sell.bring", hours)}</p>
        </div>
      </div>
      <Baskets kg={kg} />
      {error}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" className="h-14 px-2" disabled={busy} onClick={() => choose(Math.max(0, STEPS.findLastIndex((s) => s <= kg)))}>
          <Pencil size={22} aria-hidden="true" /> {t("sell.change")}
        </Button>
        <Button variant="secondary" size="lg" className="h-14 px-2 text-khata" disabled={busy} onClick={() => send(null)}>
          <X size={24} aria-hidden="true" /> {t("sell.cancel")}
        </Button>
      </div>
    </div>
  );
}

function Step({ icon: Icon, label, ...props }) {
  return (
    <Button variant="secondary" aria-label={label} className="h-20 w-20 shrink-0 rounded-full border-2 border-field px-0 text-field" {...props}>
      <Icon size={40} strokeWidth={3} aria-hidden="true" />
    </Button>
  );
}

// The amount as a picture: a basket for each mon, a smaller one for less than a mon.
function Baskets({ kg }) {
  const n = Math.max(1, Math.round(kg / MON));
  const size = kg < MON ? 24 + kg : n <= 5 ? 48 : n <= 15 ? 34 : 22;
  return (
    <div className="mt-3 flex min-h-14 flex-wrap items-end justify-center gap-1 text-mustard-ink" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <ShoppingBasket key={i} size={size} className="deal" style={{ "--i": Math.min(i, 6) }} />
      ))}
    </div>
  );
}
