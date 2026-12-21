import { Link as RouterLink } from "react-router-dom";
import { Link, NavLink } from "../lib/nav";
import { ArrowRight, LayoutDashboard, Languages, Sprout, Store, Warehouse } from "lucide-react";
import { useLang } from "../i18n";
import { APP_NAME, APP_NAME_BN } from "../config";
import { cn } from "../lib/utils";
import { useDemo } from "../lib/demo";
import { HOME, useSession } from "../lib/session";
import { intent } from "../routes";

export const roles = [
  { key: "farmer", home: "/farmer", icon: Sprout },
  { key: "hub", home: "/hub", icon: Warehouse },
  { key: "buyer", home: "/buyer", icon: Store },
  { key: "admin", home: "/admin", icon: LayoutDashboard },
];

const roleNav = {
  farmer: [
    { to: "/farmer", key: "nav.prices" },
    { to: "/farmer/lots", key: "nav.myLots" },
  ],
  hub: [
    { to: "/hub", key: "nav.newLot" },
    { to: "/hub/lots/L-1048", key: "nav.lastGrade" },
  ],
  buyer: [
    { to: "/buyer", key: "nav.catalogue" },
    { to: "/buyer/orders/ORD-2291", key: "nav.orders" },
  ],
  admin: [{ to: "/admin", key: "nav.dashboard" }],
};

function Logo({ live, sampleMode }) {
  const { lang, t } = useLang();
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label={t("nav.home")}>
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#136A3A" />
        <rect x="7" y="7" width="8" height="8" rx="2.5" fill="#F0B92A" />
        <path d="M7 20h18M7 25h12" stroke="#F6F4EC" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <span className="font-display text-xl font-bold text-field">{lang === "bn" ? APP_NAME_BN : APP_NAME}</span>
      <span className="hidden rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-medium text-ink-3 sm:inline">{t(sampleMode ? "badge.demo" : live ? "hub.live" : "badge.live")}</span>
    </Link>
  );
}

// sample: this live screen still shows the demo data, and says so.
export default function AppShell({ role, narrow = false, next, sample = false, live = false, children }) {
  const { t, lang, setLang } = useLang();
  const { session, logout } = useSession();
  const demo = useDemo();
  const sampleMode = demo || !session; // public landing + /demo show sample data; the logged-in app is live
  const links = role ? roleNav[role].filter((l) => demo || (l.key !== "nav.lastGrade" && l.key !== "nav.orders")) : []; // live: the sample-lot and sample-order links would 404
  // A logged-in user only sees their own role; the others would send them straight back. The demo shows all four.
  const shownRoles = session && !demo ? roles.filter((r) => r.home === HOME[session.user.role]) : roles;

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only z-[1001] rounded-md bg-field px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      >
        {t("skip")}
      </a>
      <header className="sticky top-0 z-[1000] border-b border-line/70 bg-paper/95">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:h-16 sm:flex-nowrap sm:py-0">
          <Logo live={live} sampleMode={sampleMode} />
          <nav aria-label={t("nav.roles")} className="order-last -mx-1 flex w-[calc(100%+0.5rem)] items-center gap-1 overflow-x-auto rounded-2xl border border-line bg-white/70 p-1 shadow-sm sm:order-none sm:mx-0 sm:ml-6 sm:w-auto">
            {shownRoles.map((r) => (
              <Link
                key={r.key}
                to={r.home}
                aria-current={role === r.key ? "page" : undefined}
                {...intent(r.home)}
                className={cn(
                  "inline-flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-2 text-xs font-medium transition-colors sm:min-h-9 sm:flex-none sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm",
                  role === r.key ? "bg-field text-white shadow-sm" : "text-ink-2 hover:bg-leaf/70"
                )}
              >
                <r.icon size={16} aria-hidden="true" />
                {t(`role.${r.key}`)}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "bn" : "en")}
            className="ml-auto inline-flex h-10 pointer-coarse:h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-medium text-ink-2 shadow-sm transition-colors hover:border-field/40 hover:bg-leaf/50"
            aria-label={lang === "en" ? "Switch to Bangla" : "Switch to English"}
          >
            <Languages size={15} aria-hidden="true" />
            {lang === "en" ? "বাংলা" : "English"}
          </button>
          {session && (
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-10 shrink-0 cursor-pointer items-center rounded-xl border border-line bg-white px-3 text-sm font-medium text-ink-2 shadow-sm transition-colors hover:border-field/40 hover:bg-leaf/50"
            >
              {t("nav.logout")}
            </button>
          )}
        </div>
        {links.length > 1 && (
          <div className="border-t border-line/60">
            <nav aria-label={t("nav.pages")} className={cn("mx-auto flex gap-5 px-4", narrow ? "max-w-md" : "max-w-6xl")}>
              {links.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end
                  {...intent(l.to)}
                  className={({ isActive }) =>
                    cn(
                      "-mb-px border-b-2 py-2.5 text-sm",
                      isActive ? "border-field font-medium text-field" : "border-transparent text-ink-3 hover:text-ink"
                    )
                  }
                >
                  {t(l.key)}
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </header>

      {(demo || sample) && (
        <p role="status" className="border-b border-mustard/40 bg-mustard-tint px-4 py-2 text-center text-sm text-mustard-ink">
          {demo ? t("banner.demo") : t("banner.sample")}
          {demo && !session && (
            <>
              {" "}
              <RouterLink to="/login" className="font-medium underline">{t("login.title")}</RouterLink>
            </>
          )}
        </p>
      )}

      <main id="main" tabIndex={-1} className={cn("page-in mx-auto w-full flex-1 px-4 pb-10 pt-6", narrow ? "max-w-md" : "max-w-6xl")}>
        {children}
        {next && demo && (
          <Link
            to={next.to}
            {...intent(next.to)}
            className="mt-10 flex items-center justify-between gap-3 rounded-2xl border border-line/80 bg-white px-5 py-4 text-[15px] text-ink shadow-soft transition-shadow hover:text-field hover:shadow-lift"
          >
            <span>
              <span className="text-ink-3">{t("next")}: </span>
              {next.label}
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        )}
      </main>

      <footer className="mt-6 border-t border-line/70 bg-paper-2/60">
        <div className="mx-auto max-w-6xl px-4 py-5 text-[13px] leading-relaxed text-ink-3">
          <p>{t(sampleMode ? "footer.sample" : live ? "hub.liveFooter" : "footer.live")}</p>
          <p>{t("footer.sdg")}</p>
        </div>
      </footer>
    </div>
  );
}
