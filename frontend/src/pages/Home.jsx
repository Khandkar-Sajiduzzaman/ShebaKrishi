import { Link } from "react-router-dom";
import { ArrowRight, LayoutDashboard, Sprout, Store, Truck, Warehouse } from "lucide-react";
import AppShell from "../components/AppShell";
import PriceLadder from "../components/PriceLadder";
import { Button, Section } from "../components/ui";
import { useLang } from "../i18n";
import { intent } from "../routes";

const roleRows = [
  { key: "farmer", to: "/demo/farmer", icon: Sprout, tile: "bg-leaf text-field" },
  { key: "hub", to: "/demo/hub", icon: Warehouse, tile: "bg-mustard-tint text-mustard-ink" },
  { key: "buyer", to: "/demo/buyer", icon: Store, tile: "bg-river-tint text-river" },
  { key: "admin", to: "/demo/admin", icon: LayoutDashboard, tile: "bg-paper-2 text-ink-2" },
];

const steps = [
  { key: "demo.step1", to: "/demo/farmer", icon: Sprout },
  { key: "demo.step2", to: "/demo/hub", icon: Warehouse },
  { key: "demo.step3", to: "/demo/buyer", icon: Store },
  { key: "demo.step4", to: "/demo/buyer/orders/ORD-2291", icon: Truck },
];

export default function Home() {
  const { t, num, lang } = useLang();
  return (
    <AppShell role={null}>
      <div className="grid items-center gap-10 py-4 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:py-10">
        <div>
          <p className="reveal mb-5 inline-flex items-center gap-2 rounded-full border border-mustard/60 bg-mustard-tint px-3.5 py-1.5 text-[13px] font-medium text-mustard-ink" style={{ "--i": 0 }}>
            <span className="h-2 w-2 rounded-full bg-mustard ring-4 ring-mustard/25" aria-hidden="true" />
            {t("home.kicker")}
          </p>
          <h1
            className={`font-display font-bold text-ink ${
              lang === "bn" ? "text-4xl leading-[1.15] sm:text-5xl" : "text-4xl leading-[1.02] sm:text-6xl"
            }`}
          >
            <span className="reveal block text-balance" style={{ "--i": 1 }}>{t("home.titleA")}</span>
            <span className="reveal block text-balance" style={{ "--i": 2 }}>
              <span className="hl">{t("home.titleB")}</span>
            </span>
          </h1>
          <p className="mt-6 max-w-[58ch] text-lg leading-relaxed text-ink-2">{t("home.lede")}</p>
          <p className="mt-3 text-sm text-ink-3">{t("home.source")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button as={Link} to="/login" size="lg">
              {t("login.title")}
            </Button>
            <Button as={Link} to="/demo/farmer" size="lg" variant="secondary" {...intent("/farmer")}>
              {t("home.ctaFarmer")}
            </Button>
            <Button as={Link} to="/demo/buyer" size="lg" variant="secondary" {...intent("/buyer")}>
              {t("home.ctaBuyer")}
            </Button>
          </div>
        </div>
        <PriceLadder />
      </div>

      <Section title={t("home.path")} className="cv mt-12">
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.key} className="reveal" style={{ "--i": i }}>
              <Link
                to={s.to}
                {...intent(s.to.replace("/demo", ""))}
                className="group relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border border-line/80 bg-white p-5 shadow-soft transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift"
              >
                <span className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-leaf text-field transition-colors group-hover:bg-field group-hover:text-white">
                    <s.icon size={22} aria-hidden="true" />
                  </span>
                  <span className="font-display text-4xl font-bold leading-none text-paper-2 transition-colors group-hover:text-mustard/70" aria-hidden="true">
                    {num(i + 1)}
                  </span>
                </span>
                <span className="sr-only">{num(i + 1)}.</span>
                <span className="text-[15px] leading-snug text-ink">{t(s.key)}</span>
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t("home.try")} className="cv">
        <ul className="grid gap-4 sm:grid-cols-2">
          {roleRows.map(({ key, to, icon: Icon, tile }, i) => (
            <li key={key} className="reveal" style={{ "--i": i }}>
              <Link
                to={to}
                {...intent(to.replace("/demo", ""))}
                className="group grid h-full grid-cols-[3rem_1fr_auto] items-center gap-4 rounded-2xl border border-line/80 bg-white p-4 shadow-soft transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift"
              >
                <span className={`grid h-12 w-12 place-items-center rounded-xl ${tile}`}>
                  <Icon size={24} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-display text-lg font-semibold text-ink">{t(`role.${key}`)}</span>
                  <span className="block text-[15px] leading-snug text-ink-2">{t(`role.${key}.desc`)}</span>
                </span>
                <span className="flex items-center gap-1 text-sm font-medium text-field">
                  <span className="hidden sm:inline">{t("role.open")}</span>
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </AppShell>
  );
}
