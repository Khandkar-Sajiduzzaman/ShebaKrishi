import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, LayoutDashboard, Sprout, Store, Truck, Warehouse } from "lucide-react";
import AppShell from "../components/AppShell";
import { photo } from "../components/PageHead";
import PriceLadder from "../components/PriceLadder";
import StoryStage, { canStory, Photo } from "../components/StoryStage";
import { CropRing } from "../components/ProduceArt";
import SpeakButton from "../components/SpeakButton";
import { Button, lean, Section } from "../components/ui";
import { useLang } from "../i18n";
import { HOME, useSession } from "../lib/session";
import { playSteps } from "../lib/steps";
import { intent } from "../routes";

const roleRows = [
  { key: "farmer", to: "/farmer", icon: Sprout },
  { key: "hub", to: "/hub", icon: Warehouse },
  { key: "buyer", to: "/buyer", icon: Store },
  { key: "admin", to: "/admin", icon: LayoutDashboard },
];

const steps = [
  { key: "home.step1", icon: Sprout, tile: "bg-field" },
  { key: "home.step2", icon: Warehouse, tile: "bg-mustard-ink" },
  { key: "home.step3", icon: Store, tile: "bg-river" },
  { key: "home.step4", icon: Truck, tile: "bg-field-2" },
];

// Word by word, so that each can fly on its own. Never letter by letter: that breaks Bangla joined letters.
const words = (text, from = 0) =>
  text.split(" ").map((w, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="word" style={{ "--i": from + i, "--x": [-1, 0.9, -0.5, 1.1][i % 4] }}>{w}</span>
    </Fragment>
  ));

export default function Home() {
  const { t, num, lang } = useLang();
  const { session } = useSession();
  const mine = session && (HOME[session.user.role] ?? "/");
  const [story, setStory] = useState(canStory);
  const list = useRef(null);
  // 0 at the top of the page, then 1 to 4 as each step reaches the middle of the screen.
  const progress = () => {
    if (!list.current) return 0;
    const ol = list.current.getBoundingClientRect();
    return Math.max(0, Math.min(steps.length, ((window.innerHeight / 2 - ol.top) / ol.height) * steps.length + 0.5));
  };
  useEffect(() => {
    if (!story) return;
    const top = (el) => Math.round(el.getBoundingClientRect().top + window.scrollY);
    return playSteps(() => [0, ...[...list.current.children].map(top), Math.round(list.current.getBoundingClientRect().bottom + window.scrollY - 64)]); // 64: the header
  }, [story]);
  return (
    <AppShell role={null} wide>
      <div className="relative text-white">
        {story && <StoryStage progress={progress} onFail={() => setStory(false)} />}
        <div className={story ? "story-text" : ""}>
          <div className="story-panel">
            {!story && <Photo n={0} />}
            <div className="story-copy">
              <h1 className={`max-w-[14ch] font-display font-bold sm:max-w-[16ch] ${lang === "bn" ? "text-4xl leading-[1.15] sm:text-6xl lg:text-7xl" : "text-5xl leading-[1.02] sm:text-7xl lg:text-8xl"}`}>
                <span className="block text-balance">{words(t("home.titleA"))}</span>
                <span className="block text-balance text-mustard">{words(t("home.titleB"), 4)}</span>
              </h1>
              <p className="mt-4 max-w-[48ch] text-base leading-relaxed text-white/90 sm:mt-6 sm:text-lg">{t("home.lede")}</p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                {mine ? (
                  <Button as={Link} to={mine} size="lg" className="h-16 px-8 text-xl" {...intent(mine)}>
                    {t("home.ctaMine")}
                    <ArrowRight size={24} aria-hidden="true" />
                  </Button>
                ) : (
                  <>
                    <Button as={Link} to="/farmer" size="lg" className="h-16 px-6 text-xl" {...intent("/farmer")}>
                      <Sprout size={28} aria-hidden="true" />
                      {t("home.ctaFarmer")}
                    </Button>
                    <Button as={Link} to="/buyer" size="lg" variant="secondary" className="h-16 px-6 text-xl" {...intent("/buyer")}>
                      <Store size={28} aria-hidden="true" />
                      {t("home.ctaBuyer")}
                    </Button>
                  </>
                )}
                <SpeakButton text={t("speak.home")} className="h-16 w-16 max-sm:absolute max-sm:right-4 max-sm:top-1" />
              </div>
            </div>
          </div>
          <h2 className="sr-only">{t("home.path")}</h2>
          <ol ref={list}>
            {steps.map((s, i) => (
              <li key={s.key} className="story-panel">
                {!story && <Photo n={i + 1} />}
                <div className="story-copy">
                  <span className="flex items-end gap-5">
                    <span className="story-number font-display font-bold text-mustard">{num(i + 1)}</span>
                    <span className={`story-icon grid h-20 w-20 place-items-center rounded-3xl sm:h-24 sm:w-24 ${s.tile}`}>
                      <s.icon size={48} aria-hidden="true" />
                    </span>
                  </span>
                  <span className="mt-3 block max-w-[13ch] text-balance font-display text-5xl font-bold leading-[1.1] sm:text-7xl lg:text-8xl">
                    {words(t(s.key))}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <section className="crop-stage">
        <h2 className="px-4 text-center font-display text-4xl font-bold sm:text-6xl">{t("home.crops")}</h2>
        <CropRing />
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 pt-6">
      <Section title={t("home.money")} aside={t("home.kicker")}>
        <div className="rise"><PriceLadder /></div>
        <p className="mt-3 text-sm text-ink-3">{t("home.source")}</p>
      </Section>

      {!mine && (
        <Section title={t("home.try")}>
          <ul className="grid gap-4 sm:grid-cols-2">
            {roleRows.map(({ key, to, icon: Icon }) => (
              <li key={key} className="rise">
                <Link
                  to={to}
                  {...intent(to)}
                  {...lean}
                  className="lean role-card group"
                >
                  <img src={photo(key, "p")} alt="" loading="lazy" decoding="async" />
                  <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white text-field shadow-lift">
                    <Icon size={34} aria-hidden="true" />
                  </span>
                  <span className="relative flex-1">
                    <span className="block font-display text-2xl font-semibold sm:text-3xl">{t(`role.${key}`)}</span>
                    <span className="block text-[15px] leading-snug">{t(`role.${key}.desc`)}</span>
                  </span>
                  <ArrowRight size={26} className="relative shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      </div>
    </AppShell>
  );
}
