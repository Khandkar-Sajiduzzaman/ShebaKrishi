import { useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, LayoutDashboard, Sprout, Store, Truck, Warehouse } from "lucide-react";
import AppShell from "../components/AppShell";
import PriceLadder from "../components/PriceLadder";
import ProduceStage, { can3D } from "../components/ProduceStage";
import SpeakButton from "../components/SpeakButton";
import { Button, Section } from "../components/ui";
import { useLang } from "../i18n";
import { HOME, useSession } from "../lib/session";
import { intent } from "../routes";

const roleRows = [
  { key: "farmer", to: "/farmer", icon: Sprout, tile: "bg-leaf text-field" },
  { key: "hub", to: "/hub", icon: Warehouse, tile: "bg-mustard-tint text-mustard-ink" },
  { key: "buyer", to: "/buyer", icon: Store, tile: "bg-river-tint text-river" },
  { key: "admin", to: "/admin", icon: LayoutDashboard, tile: "bg-paper-2 text-ink-2" },
];

const steps = [
  { key: "home.step1", icon: Sprout, tile: "bg-field" },
  { key: "home.step2", icon: Warehouse, tile: "bg-mustard-ink" },
  { key: "home.step3", icon: Store, tile: "bg-river" },
  { key: "home.step4", icon: Truck, tile: "bg-field-2" },
];

const tellStory = () => can3D() && !matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Home() {
  const { t, num, lang } = useLang();
  const { session } = useSession();
  const mine = session && (HOME[session.user.role] ?? "/");
  const story = useRef(tellStory()).current;
  const stage = useRef(null);
  const list = useRef(null);
  // 0 at the top of the page, then 1 to 4 as each step reaches the middle of the free space.
  const progress = () => {
    if (!stage.current || !list.current) return 0;
    const pic = stage.current.getBoundingClientRect(), ol = list.current.getBoundingClientRect();
    const stacked = pic.left < ol.right;
    const line = ((stacked ? pic.bottom : 0) + window.innerHeight) / 2;
    return Math.max(0, Math.min(steps.length, ((line - ol.top) / ol.height) * steps.length + 0.5));
  };
  return (
    <AppShell role={null}>
      <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-[1.05fr_1fr]">
        <div ref={stage} className={`lg:order-last ${story ? "story-stage" : ""}`}>
          <ProduceStage crop="crate" size={280} progress={story ? progress : undefined} className="mx-auto h-full min-h-56 w-full" />
        </div>
        <div>
          <div className={story ? "story-intro" : "py-4"}>
            <h1
              className={`font-display font-bold text-ink ${
                lang === "bn" ? "text-4xl leading-[1.15] sm:text-5xl" : "text-4xl leading-[1.02] sm:text-6xl"
              }`}
            >
              <span className="reveal block text-balance" style={{ "--i": 0 }}>{t("home.titleA")}</span>
              <span className="reveal block text-balance" style={{ "--i": 1 }}>
                <span className="hl">{t("home.titleB")}</span>
              </span>
            </h1>
            <p className="mt-6 max-w-[58ch] text-lg leading-relaxed text-ink-2">{t("home.lede")}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {mine ? (
                <Button as={Link} to={mine} size="lg" className="h-16 px-8 text-xl" {...intent(mine)}>
                  {t("home.ctaMine")}
                  <ArrowRight size={24} aria-hidden="true" />
                </Button>
              ) : (
                <>
                  <Button as={Link} to="/farmer" size="lg" className="h-16 px-7 text-xl" {...intent("/farmer")}>
                    <Sprout size={28} aria-hidden="true" />
                    {t("home.ctaFarmer")}
                  </Button>
                  <Button as={Link} to="/buyer" size="lg" variant="secondary" className="h-16 px-7 text-xl" {...intent("/buyer")}>
                    <Store size={28} aria-hidden="true" />
                    {t("home.ctaBuyer")}
                  </Button>
                </>
              )}
              <SpeakButton text={t("speak.home")} className="h-16 w-16" />
            </div>
          </div>
          <h2 className="sr-only">{t("home.path")}</h2>
          <ol ref={list} className={story ? "" : "grid gap-4 py-6"}>
            {steps.map((s, i) => (
              <li key={s.key} className={`flex items-center gap-4 ${story ? "story-step" : ""}`}>
                <span className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-white shadow-soft ${s.tile}`}>
                  <s.icon size={34} aria-hidden="true" />
                </span>
                <span className={`leading-snug text-ink ${story ? "font-display text-2xl font-semibold sm:text-3xl" : "text-lg"}`}>
                  <span className="mr-1.5 font-display font-bold text-field">{num(i + 1)}.</span>
                  {t(s.key)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <Section title={t("home.money")} aside={t("home.kicker")}>
        <div className="rise"><PriceLadder /></div>
        <p className="mt-3 text-sm text-ink-3">{t("home.source")}</p>
      </Section>

      {!mine && (
        <Section title={t("home.try")}>
          <ul className="grid gap-4 sm:grid-cols-2">
            {roleRows.map(({ key, to, icon: Icon, tile }) => (
              <li key={key} className="rise">
                <Link
                  to={to}
                  {...intent(to)}
                  className="tilt group grid h-full grid-cols-[4rem_1fr_auto] items-center gap-4 rounded-2xl border border-line/80 bg-white p-4 shadow-soft"
                >
                  <span className={`grid h-16 w-16 place-items-center rounded-2xl ${tile}`}>
                    <Icon size={34} aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-display text-xl font-semibold text-ink">{t(`role.${key}`)}</span>
                    <span className="block text-[15px] leading-snug text-ink-2">{t(`role.${key}.desc`)}</span>
                  </span>
                  <ArrowRight size={22} className="text-field transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </AppShell>
  );
}
