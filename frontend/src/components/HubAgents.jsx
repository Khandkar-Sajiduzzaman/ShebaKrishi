import { useState } from "react";
import { UserPlus } from "lucide-react";
import ConfirmDialog from "./ConfirmDialog";
import Pending from "./Pending";
import { Button, Section } from "./ui";
import { useLang } from "../i18n";
import { api } from "../lib/api";
import { phoneOk, toE164 } from "../lib/phone";
import { useSession } from "../lib/session";
import { toast } from "../lib/toast";
import { useLive } from "../lib/useLive";

const field = "mt-1.5 h-12 w-full rounded-md border border-line bg-white px-3 text-base text-ink focus:outline-2 focus:outline-field";

// Who runs each hub. Only the admin adds agents, and confirms first: this number gets full access to the hub.
export default function HubAgents({ hubs }) {
  const { t, num, d } = useLang();
  const { session, logout } = useSession();
  const agents = useLive("/admin/hub-agents");
  const [phone, setPhone] = useState("");
  const [picked, setPicked] = useState("");
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const hubId = picked || hubs[0]?.id;
  const hubName = d(hubs.find((h) => h.id === hubId)?.name ?? "");
  const number = toE164(phone);

  const check = (e) => {
    e.preventDefault();
    if (!phoneOk(number)) return setError(t("login.phoneErr"));
    setError("");
    setAsking(true);
  };

  const add = async () => {
    setBusy(true);
    try {
      await api("/admin/hub-agents", { method: "POST", token: session.token, body: { phone: number, hubId } });
      toast.success(t("agents.done", { phone: num(number), hub: hubName }));
      setPhone("");
      agents.reload();
    } catch (err) {
      if (err.status === 401) return logout();
      setError(t(err.code === "phone_taken" ? "agents.taken" : err.code === "network_error" ? "login.offline" : "login.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t("agents.title")}>
      {!agents.data ? (
        <Pending error={agents.error} onRetry={agents.reload} />
      ) : (
        <ul className="divide-y divide-line border-y border-line text-[15px]">
          {agents.data.map((a) => (
            <li key={a.phone} className="flex justify-between gap-3 py-2">
              <span className="tabular-nums text-ink">{num(a.phone)}</span>
              <span className="text-ink-2">{d(a.hub)}</span>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={check} noValidate>
        <label className="block">
          <span className="text-sm font-medium text-ink-2">{t("agents.phone")}</span>
          <input name="agentPhone" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} aria-describedby="agent-error" className={field} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-ink-2">{t("admin.col.hub")}</span>
          <select name="agentHub" value={hubId ?? ""} onChange={(e) => setPicked(e.target.value)} className={field}>
            {hubs.map((h) => <option key={h.id} value={h.id}>{d(h.name)}</option>)}
          </select>
        </label>
        <Button type="submit" size="lg" disabled={busy || !hubId}><UserPlus size={18} aria-hidden="true" /> {t("agents.add")}</Button>
      </form>
      <p id="agent-error" role="alert" className="mt-2 text-sm text-khata">{error}</p>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("agents.askTitle", { phone: num(number) })}
        description={t("agents.askBody", { hub: hubName })}
        confirmLabel={t("agents.add")}
        onConfirm={add}
      />
    </Section>
  );
}
