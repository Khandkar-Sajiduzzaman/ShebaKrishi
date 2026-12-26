import { Fragment } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Sprout, Store } from "lucide-react";
import { useLang } from "../i18n";
import { intent } from "../routes";
import { Button } from "./ui";

// Word by word, so that each can come into focus on its own. Never letter by letter: that breaks Bangla joined letters.
export const words = (text, from = 0) =>
  text.split(" ").map((w, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className="word" style={{ "--i": from + i }}>{w}</span>
    </Fragment>
  ));

// What the home page says first: the promise and the two ways in. Also written into index.html (firstLook.jsx).
export default function FirstWords({ mine, children }) {
  const { t, lang } = useLang();
  return (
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
        {children}
      </div>
    </div>
  );
}
