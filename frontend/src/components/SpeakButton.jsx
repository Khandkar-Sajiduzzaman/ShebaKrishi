import { useEffect } from "react";
import { Square, Volume2, VolumeX } from "lucide-react";
import { useLang } from "../i18n";
import { canSpeak, say, stop, useSpeech, warm } from "../lib/speak";
import { afterLoad, cn } from "../lib/utils";

// Tap to hear `text`, tap again to stop. `wide` is the main button of a screen; otherwise it is a round icon.
// The clips of a `main` button are fetched before the tap.
export default function SpeakButton({ text, about, wide = false, main = wide, className }) {
  const { t, lang } = useLang();
  const { text: now, noVoice } = useSpeech();
  useEffect(() => stop, [lang]); // leaving the page or changing language ends the reading
  useEffect(() => {
    if (!main) return;
    return afterLoad(() => warm(text, lang));
  }, [main, text, lang]);
  if (!canSpeak(lang)) return null;
  const on = now === text;
  const label = t(on ? "speak.stop" : "speak.listen");
  return (
    <>
      <button
        type="button"
        onClick={() => (on ? stop() : say(text, lang))}
        aria-label={about ? `${label}: ${about}` : label}
        className={cn(
          "inline-flex shrink-0 cursor-pointer items-center justify-center gap-3 font-semibold transition-[background-color,transform] active:scale-95",
          wide ? "min-h-16 w-full rounded-2xl bg-mustard px-5 text-xl text-ink shadow-soft" : "h-12 w-12 rounded-full bg-mustard-tint text-mustard-ink",
          on && "bg-field text-white",
          className
        )}
      >
        {on ? <Square size={wide ? 22 : 18} fill="currentColor" aria-hidden="true" /> : <Volume2 size={wide ? 30 : 22} aria-hidden="true" />}
        {wide && label}
        {wide && on && (
          <span className="flex h-7 items-center gap-1" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="voice-bar h-full w-1 rounded-full bg-mustard" style={{ "--i": i }} />
            ))}
          </span>
        )}
      </button>
      {wide && noVoice && (
        <p role="status" className="mt-2 flex items-center gap-2 text-sm text-ink-2">
          <VolumeX size={24} className="shrink-0 text-khata" aria-hidden="true" />
          {t("speak.noVoice")}
        </p>
      )}
    </>
  );
}
