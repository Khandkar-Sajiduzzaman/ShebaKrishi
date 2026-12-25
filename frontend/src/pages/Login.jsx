import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { KeyRound, LogIn, Send, Smartphone } from "lucide-react";
import AppShell from "../components/AppShell";
import SpeakButton from "../components/SpeakButton";
import { Button } from "../components/ui";
import { useLang } from "../i18n";
import { api } from "../lib/api";
import { HOME, useSession } from "../lib/session";

const field = "mt-1.5 h-16 w-full rounded-2xl border-2 border-line bg-white px-4 text-2xl tracking-wide text-ink focus:outline-2 focus:outline-field";

// 01711000101, 8801711000101 and +8801711000101 all become +8801711000101, the form the backend accepts.
const toE164 = (raw) => {
  const d = raw.replace(/[\s-]/g, "").replace(/^\+/, "");
  return "+" + (d.startsWith("01") ? "88" + d : d);
};
// Seeded number shown as the hint, by the page the visitor was headed to (seed.py); farmer is the default.
const HINT = { "/buyer": "01700000004", "/hub": "01700000002", "/admin": "01700000001" };
const phoneOk = (p) => /^\+8801\d{9}$/.test(p);

export default function Login() {
  const { t, num } = useLang();
  const { session, login } = useSession();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(null); // the answer of POST /auth/otp/request, once we have one
  const [wait, setWait] = useState(0); // seconds until a new code may be asked
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  if (session) return <Navigate to={HOME[session.user.role] ?? "/"} replace />;

  const fail = (e) => {
    if (e.code === "otp_rate_limited") {
      setWait(e.details?.retryAfterSec ?? 60);
      return setError(t("login.tooMany", { s: num(e.details?.retryAfterSec ?? 60) }));
    }
    setError(e.code === "network_error" ? t("login.offline") : e.code === "invalid_code" ? t("login.codeErr") : e.code === "validation_error" ? t("login.phoneErr") : t("login.error"));
  };

  const requestCode = async (e) => {
    e?.preventDefault();
    const number = toE164(phone);
    if (!phoneOk(number)) return setError(t("login.phoneErr"));
    setBusy(true);
    setError("");
    try {
      const res = await api("/auth/otp/request", { method: "POST", body: { phone: number } });
      setSent({ ...res, phone: number });
      setWait(res.retryAfterSec ?? 60);
      setCode("");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError(t("login.codeShape"));
    setBusy(true);
    setError("");
    try {
      const res = await api("/auth/otp/verify", { method: "POST", body: { phone: sent.phone, code } });
      login(res);
      const home = HOME[res.user.role] ?? "/";
      navigate(from?.startsWith(home) ? from : home, { replace: true }); // go back where they were headed, if their role may
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell narrow>
      <div className="flex items-center gap-4">
        <span key={sent ? "code" : "phone"} className="turn-in grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-leaf text-field" aria-hidden="true">
          {sent ? <KeyRound size={34} /> : <Smartphone size={34} />}
        </span>
        <h1 className="flex-1 font-display text-3xl font-semibold text-ink">{t("login.title")}</h1>
      </div>
      {/* Codes are read digit by digit, so "482913" is not heard as a sum. */}
      <SpeakButton
        wide
        className="mt-5"
        text={!sent ? t("speak.loginPhone") : [t("speak.loginCode"), sent.demoCode && `${[...String(sent.demoCode)].map(num).join(", ")}.`].filter(Boolean).join(" ")}
      />

      {!sent ? (
        <form className="mt-5 space-y-4" onSubmit={requestCode} noValidate>
          <div>
            <label htmlFor="login-phone" className="text-sm font-medium text-ink-2">{t("login.phoneLabel")}</label>
            <input
              id="login-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-describedby="login-hint login-error"
              className={field}
            />
            <span id="login-hint" className="mt-1 block text-[13px] text-ink-3">{t("login.phoneHint", { n: num(HINT[Object.keys(HINT).find((p) => from?.startsWith(p))] ?? "01711000101") })}</span>
          </div>
          <p id="login-error" role="alert" className="text-sm text-khata">{error}</p>
          <Button type="submit" size="lg" className="h-16 w-full text-xl" disabled={busy}>{t("login.send")}<Send size={24} aria-hidden="true" /></Button>
        </form>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={verify} noValidate>
          <p className="text-[15px] text-ink-2">{t("login.codeSent", { phone: num(sent.phone) })}</p>
          {sent.demoCode && (
            <p className="rounded-md bg-mustard-tint px-3 py-2 text-sm text-ink">
              <strong>{t("login.demoCode", { code: num(sent.demoCode) })}</strong>
              <span className="block text-ink-2">{t("login.demoNote")}</span>
            </p>
          )}
          <label className="block">
            <span className="text-sm font-medium text-ink-2">{t("login.codeLabel")}</span>
            <input
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              aria-describedby="login-error"
              className={field}
            />
          </label>
          <p id="login-error" role="alert" className="text-sm text-khata">{error}</p>
          <Button type="submit" size="lg" className="h-16 w-full text-xl" disabled={busy}>{t("login.verify")}<LogIn size={24} aria-hidden="true" /></Button>
          <div className="flex items-center justify-between gap-3 text-sm">
            <button type="button" className="min-h-11 text-ink-2 underline" onClick={() => { setSent(null); setError(""); }}>
              {t("login.change")}
            </button>
            <button type="button" className="min-h-11 text-field underline disabled:text-ink-3 disabled:no-underline" disabled={wait > 0 || busy} onClick={requestCode}>
              {wait > 0 ? t("login.resendIn", { s: num(wait) }) : t("login.resend")}
            </button>
          </div>
        </form>
      )}
    </AppShell>
  );
}
