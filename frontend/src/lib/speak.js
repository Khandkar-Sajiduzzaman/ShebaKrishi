// Read-aloud for people who cannot read: the phone's own speech engine, so nothing is downloaded.
import { useEffect, useSyncExternalStore } from "react";

let state = { text: null, noVoice: false }; // text = what is being read right now
const listeners = new Set();
const set = (next) => {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
};
const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export const canSpeak = () => "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

// Android reports "bn_BD", desktop browsers "bn-BD".
const voiceFor = (lang) => window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));

export function stop() {
  if (canSpeak()) window.speechSynthesis.cancel();
  set({ text: null });
}

export function say(text, lang) {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const voice = voiceFor(lang);
  // An empty list only means the voices are still loading; a list without this language means there is none.
  if (!voice && synth.getVoices().length > 0) return set({ text: null, noVoice: true });
  set({ text, noVoice: false });
  // One utterance per sentence: Chrome cuts off long ones after about 15 seconds.
  const parts = text.split(/(?<=[।.!?])\s+/).filter(Boolean);
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = lang === "bn" ? "bn-BD" : "en-US";
    if (voice) u.voice = voice;
    u.rate = 0.9;
    const done = () => state.text === text && set({ text: null });
    if (i === parts.length - 1) u.onend = done;
    // "interrupted" and "canceled" come from our own cancel(), when a new text has already started.
    u.onerror = (e) => e.error !== "interrupted" && e.error !== "canceled" && done();
    synth.speak(u);
  });
}

export function useSpeech() {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (canSpeak()) window.speechSynthesis.getVoices(); // starts loading the list, so the first tap finds it
  }, []);
  return s;
}
