import { Link } from "react-router-dom";
import { ArrowRight, LayoutDashboard, Sprout, Store, Warehouse } from "lucide-react";
import AppShell from "../components/AppShell";
import PriceLadder from "../components/PriceLadder";
import { Button, Section } from "../components/ui";
import { useLang } from "../i18n";
import { intent } from "../routes";

const roleRows = [
  { key: "farmer", to: "/farmer", icon: Sprout },
  { key: "hub", to: "/hub", icon: Warehouse },
  { key: "buyer", to: "/buyer", icon: Store },
  { key: "admin", to: "/admin", icon: LayoutDashboard },
];

const steps = [
  { key: "demo.step1", to: "/farmer" },
  { key: "demo.step2", to: "/hub" },
  { key: "demo.step3", to: "/buyer" },
  { key: "demo.step4", to: "/buyer/orders/ORD-2291" },
];

export default function Home() {
  const { t, num } = useLang();
  return (
    <AppShell role={null}>
      <div className="grid items-center gap-10 py-4 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:py-10">
        <div>
          <h1 className="max-w-[20ch] font-display text-4xl font-bold leading-[1.05] text-ink sm:text-5xl">
            {t("home.title")}
          </h1>
          <p className="mt-5 max-w-[58ch] text-lg leading-relaxed text-ink-2">{t("home.lede")}</p>
          <p className="mt-2 text-sm text-ink-3">{t("home.source")}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button as={Link} to="/farmer" size="lg" {...intent("/farmer")}>
              {t("home.ctaFarmer")}
            </Button>
            <Button as={Link} to="/buyer" size="lg" variant="secondary" {...intent("/buyer")}>
              {t("home.ctaBuyer")}
            </Button>
          </div>
        </div>
        <PriceLadder />
      </div>

      <Section title={t("home.path")} className="defer-paint mt-12">
        <ol className="grid gap-4 sm:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.key} className="relative">
              <Link to={s.to} {...intent(s.to)} className="group flex gap-3 sm:block">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-field bg-paper font-display font-bold text-field group-hover:bg-field group-hover:text-white">
                  {num(i + 1)}
                </span>
                <span className="text-[15px] leading-snug text-ink group-hover:text-field sm:mt-2 sm:block">{t(s.key)}</span>
              </Link>
              {i < steps.length - 1 && (
                <span className="absolute left-10 right-2 top-4 hidden h-px bg-line sm:block" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t("home.try")}>
        <ul className="divide-y divide-line">
          {roleRows.map(({ key, to, icon: Icon }) => (
            <li key={key}>
              <Link to={to} {...intent(to)} className="group grid grid-cols-[2.25rem_1fr_auto] items-center gap-4 py-3.5">
                <Icon size={22} className="text-field" aria-hidden="true" />
                <span>
                  <span className="block font-display text-lg font-semibold text-ink">{t(`role.${key}`)}</span>
                  <span className="block text-[15px] text-ink-2">{t(`role.${key}.desc`)}</span>
                </span>
                <span className="flex items-center gap-1 text-sm text-field">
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
