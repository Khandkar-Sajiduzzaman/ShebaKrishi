import { Link, NavLink } from "react-router-dom";
import { ArrowRight, Languages } from "lucide-react";
import { useLang } from "../i18n";
import { APP_NAME, APP_NAME_BN } from "../config";
import { cn } from "../lib/utils";
import { intent } from "../routes";

export const roles = [
  { key: "farmer", home: "/farmer" },
  { key: "hub", home: "/hub" },
  { key: "buyer", home: "/buyer" },
  { key: "admin", home: "/admin" },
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

function Logo() {
  const { lang, t } = useLang();
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Home">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <rect width="32" height="32" rx="6" fill="#0E5A3A" />
        <rect x="7" y="7" width="8" height="8" rx="1.5" fill="#F2C230" />
        <path d="M7 20h18M7 25h12" stroke="#F3F5EF" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <span className="font-display text-xl font-bold text-field">{lang === "bn" ? APP_NAME_BN : APP_NAME}</span>
      <span className="hidden rounded-[4px] border border-line px-1 text-[11px] text-ink-3 sm:inline">{t("mockup")}</span>
    </Link>
  );
}

export default function AppShell({ role, narrow = false, next, children }) {
  const { t, lang, setLang } = useLang();
  const links = role ? roleNav[role] : [];

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only z-[1001] rounded-md bg-field px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      >
        {t("skip")}
      </a>
      <header className="sticky top-0 z-[1000] border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:h-14 sm:flex-nowrap sm:py-0">
          <Logo />
          <nav aria-label="Roles" className="order-last -mx-2.5 flex w-[calc(100%+1.25rem)] items-center sm:order-none sm:mx-0 sm:ml-6 sm:w-auto">
            {roles.map((r) => (
              <Link
                key={r.key}
                to={r.home}
                aria-current={role === r.key ? "page" : undefined}
                {...intent(r.home)}
                className={cn(
                  "whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm transition-colors duration-150",
                  role === r.key ? "bg-ink text-white" : "text-ink-2 hover:bg-paper-2"
                )}
              >
                {t(`role.${r.key}`)}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "bn" : "en")}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-white px-2.5 text-sm text-ink-2 hover:bg-paper-2 ml-auto"
            aria-label={lang === "en" ? "Switch to Bangla" : "Switch to English"}
          >
            <Languages size={15} aria-hidden="true" />
            {lang === "en" ? "বাংলা" : "English"}
          </button>
        </div>
        {links.length > 1 && (
          <div className="border-t border-line/70">
            <nav aria-label="Pages" className={cn("mx-auto flex gap-5 px-4", narrow ? "max-w-md" : "max-w-6xl")}>
              {links.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end
                  {...intent(l.to)}
                  className={({ isActive }) =>
                    cn(
                      "-mb-px border-b-2 py-2 text-sm transition-colors duration-150",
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

      <main id="main" tabIndex={-1} className={cn("page-in mx-auto w-full flex-1 px-4 pb-10 pt-6", narrow ? "max-w-md" : "max-w-6xl")}>
        {children}
        {next && (
          <Link
            to={next.to}
            {...intent(next.to)}
            className="mt-10 flex items-center justify-between gap-3 border-y border-line py-3 text-[15px] text-ink hover:text-field"
          >
            <span>
              <span className="text-ink-3">{t("next")}: </span>
              {next.label}
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        )}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-5 text-[13px] leading-relaxed text-ink-3">
          <p>{t("footer.sample")}</p>
          <p>{t("footer.sdg")}</p>
        </div>
      </footer>
    </div>
  );
}
