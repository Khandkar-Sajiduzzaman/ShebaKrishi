import { useState } from "react";
import { UserPlus } from "lucide-react";
import Sheet from "./Sheet";
import { Button } from "./ui";
import { useLang } from "../i18n";
import { api } from "../lib/api";
import { phoneOk, toE164 } from "../lib/phone";
import { useSession } from "../lib/session";
import { toast } from "../lib/toast";

const field = "mt-1.5 h-12 w-full rounded-md border border-line bg-white px-3 text-base text-ink focus:outline-2 focus:outline-field";

// The hub agent registers a farmer at the counter. The farmer then logs in with this phone number.
export default function AddFarmer({ onClose, onAdded }) {
  const { t, lang } = useLang();
  const { session, logout } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]));
    const phone = toE164(f.phone);
    if (!f.en || !f.village) return setError(t("addFarmer.missing"));
    if (!phoneOk(phone)) return setError(t("login.phoneErr"));
    setBusy(true);
    setError("");
    try {
      const farmer = await api("/hubs/me/farmers", { method: "POST", token: session.token, body: { ...f, phone } });
      toast.success(t("addFarmer.done", { name: (lang === "bn" && farmer.bn) || farmer.en }));
      onAdded(farmer);
    } catch (err) {
      if (err.status === 401) return logout();
      setError(t(err.code === "phone_taken" ? "addFarmer.taken" : err.code === "network_error" ? "login.offline" : "login.error"));
      setBusy(false);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()} title={t("addFarmer.title")} description={t("addFarmer.sub")}>
      <form className="space-y-3" onSubmit={save} noValidate>
        {[
          ["phone", { type: "tel", inputMode: "tel", maxLength: 20 }],
          ["en", { maxLength: 80 }],
          ["bn", { maxLength: 80, lang: "bn" }],
          ["village", { maxLength: 80 }],
        ].map(([name, props]) => (
          <label key={name} className="block">
            <span className="text-sm font-medium text-ink-2">{t(`addFarmer.${name}`)}</span>
            <input name={name} autoComplete="off" aria-describedby="add-farmer-error" className={field} {...props} />
          </label>
        ))}
        <p id="add-farmer-error" role="alert" className="text-sm text-khata">{error}</p>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          <UserPlus size={18} aria-hidden="true" /> {t("addFarmer.save")}
        </Button>
      </form>
    </Sheet>
  );
}
