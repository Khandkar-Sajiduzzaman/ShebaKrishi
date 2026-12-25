import { Fragment, useDeferredValue, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, LayoutDashboard, Sprout, Store, Warehouse } from "lucide-react";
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

const steps = ["home.step1", "home.step2", "home.step3", "home.step4"];

// Word by word, so that each can come into focus on its own. Never letter by letter: that breaks Bangla joined letters.
const words = (text, from = 0) =>
  text.split(" ").map((w, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="word" style={{ "--i": from + i }}>{w}</span>
    </Fragment>
  ));

export default function Home() {
  const { t, num, lang } = useLang();
  const { session } = useSession();
  const mine = session && (HOME[session.user.role] ?? "/");
  const [story] = useState(canStory);
  const [scene, setScene] = useState(0); // the step whose words are on show; -1 while the picture is changing
  const marks = useRef(null);
  const rest = useDeferredValue(true, false); // the page below the story is built once the first screen is up
  // 0 at the top of the page, then 1 to 4 as the reader reaches each step.
  const progress = () => {
    const box = marks.current?.getBoundingClientRect();
    return box?.height ? Math.max(0, Math.min(steps.length, -box.top / marks.current.firstChild.offsetHeight)) : 0;
  };
  useEffect(() => {
    // Fingers get the browser's own scrolling, which stops at each scene by itself (index.css).
    if (!story || matchMedia("(pointer: coarse)").matches) return;
    const top = (y) => Math.round(y + window.scrollY);
    return playSteps(() => [0, ...[...marks.current.children].slice(1).map((m) => top(m.getBoundingClientRect().top)), top(marks.current.getBoundingClientRect().bottom - 64)]); // 64: the header
  }, [story]);
  const panel = (n) => ({ className: "story-panel", "data-on": !story || scene === n || undefined });
  return (
    <AppShell role={null} wide>
      <div className={story ? "story" : ""}>
        <div className={story ? "story-stage" : "text-white"}>
          {story && <StoryStage progress={progress} onScene={setScene} />}
          {/* The words never move with the page, so a focused link has to bring its own scene back. */}
          <div {...panel(0)} onFocus={() => story && scene !== 0 && window.scrollTo(0, 0)}>
            {!story && <Photo n={0} />}
            <div className="story-copy">
              <h1 className={`max-w-[14ch] font-display font-bold sm:max-w-[16ch] ${lang === "bn" ? "text-4xl leading-[1.15] sm:text-[min(3.75rem,9vh)]" : "text-5xl leading-[1.02] sm:text-[min(5rem,10vh)]"}`}>
                <span className="block text-balance">{words(t("home.titleA"))}</span>
                <span className="block text-balance text-mustard">{words(t("home.titleB"), 4)}</span>
              </h1>
              <p className="soft mt-4 max-w-[48ch] text-base max-sm:sr-only [@media(max-height:32rem)]:sr-only leading-relaxed text-white/90 sm:mt-6 sm:text-lg">{t("home.lede")}</p>
              <div className="soft mt-6 flex flex-wrap items-center gap-3">
                {mine ? (
                  <Button as={Link} to={mine} size="lg" className="h-16 px-8 text-xl" {...intent(mine)}>
                    {t("home.ctaMine")}
                    <ArrowRight size={24} aria-hidden="true" />
                  </Button>
                ) : (
                  <>
                    <Button as={Link} to="/farmer" size="lg" className="h-16 px-6 text-xl max-sm:flex-1 max-sm:whitespace-nowrap max-sm:px-2" {...intent("/farmer")}>
                      <Sprout size={28} aria-hidden="true" />
                      {t("home.ctaFarmer")}
                    </Button>
                    <Button as={Link} to="/buyer" size="lg" variant="secondary" className="h-16 px-6 text-xl max-sm:flex-1 max-sm:whitespace-nowrap max-sm:px-2" {...intent("/buyer")}>
                      <Store size={28} aria-hidden="true" />
                      {t("home.ctaBuyer")}
                    </Button>
                  </>
                )}
                <SpeakButton text={t("speak.home")} className="h-16 w-16 max-sm:absolute max-sm:right-4 max-sm:top-1" />
              </div>
            </div>
            {story && <ChevronDown size={36} className="soft story-more" aria-hidden="true" />}
          </div>
          <h2 className="sr-only">{t("home.path")}</h2>
          <ol>
            {steps.map((key, i) => (
              <li key={key} {...panel(i + 1)}>
                {!story && <Photo n={i + 1} />}
                <div className="story-copy">
                  <span className="soft block font-display text-3xl font-bold text-mustard sm:text-5xl">{num(i + 1)}</span>
                  <span className={`mt-2 block max-w-[13ch] text-balance font-display font-bold sm:mt-4 ${lang === "bn" ? "text-4xl leading-[1.2] sm:text-[min(3.25rem,9vh)]" : "text-5xl leading-[1.05] sm:text-[min(3.75rem,9vh)]"}`}>
                    {words(t(key))}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>
        {story && <div ref={marks} className="story-marks" aria-hidden="true">{[0, ...steps].map((k) => <div key={k} />)}</div>}
      </div>

      {rest && <div className="after-story">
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
      </div>}
    </AppShell>
  );
}
