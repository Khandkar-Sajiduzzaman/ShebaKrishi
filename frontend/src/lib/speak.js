// Read-aloud for people who cannot read. Bangla uses our own clips (voice.js) on every phone: many phones list a Bangla
// voice that says it has started and then makes no sound. The phone's voice is for English, and for when no clip can be had.
import { useEffect, useSyncExternalStore } from "react";

let state = { text: null, noVoice: false }; // text = what is being read right now
const listeners = new Set();
const set = (next) => {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
};
const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));

const hasEngine = () => "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
const hasClips = (lang) => lang === "bn" && "AudioContext" in window;
export const canSpeak = (lang) => hasEngine() || hasClips(lang);

let audio; // one AudioContext, made on the first tap: browsers allow sound only after one
let turn = 0; // goes up on every say() and stop(), so an older reading that is still loading stays silent
let stopClips = () => {};

// Android reports "bn_BD", desktop browsers "bn-BD". Best first: a "Natural" voice, and Bangladesh before India.
const score = (v) => (/natural/i.test(v.name) ? 2 : 0) + (/bd$/i.test(v.lang) ? 4 : 0);
const voiceFor = (lang) =>
  hasEngine()
    ? window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang)).sort((a, b) => score(b) - score(a))[0]
    : undefined;

function hush() {
  turn += 1;
  stopClips();
  stopClips = () => {};
  if (hasEngine()) window.speechSynthesis.cancel();
}

export function stop() {
  hush();
  set({ text: null });
}

export function say(text, lang) {
  hush();
  if (!hasClips(lang)) return sayWithPhone(text, lang);
  if (navigator.audioSession) navigator.audioSession.type = "playback"; // iPhone: be heard with the side switch on silent
  audio ??= new AudioContext();
  audio.resume(); // during the tap, or the browser keeps the clips silent
  return sayWithClips(text, () => sayWithPhone(text, lang));
}

// Fetches the clips of a text that is likely to be asked for, so that the tap answers at once on a slow line too.
export const warm = (text, lang) => {
  if (hasClips(lang) && !navigator.connection?.saveData) import("./voice").then((v) => v.warm(text)).catch(() => {});
};

async function sayWithClips(text, onFail) {
  const mine = turn;
  const cancelled = () => mine !== turn;
  set({ text, noVoice: false });
  try {
    const { play } = await import("./voice");
    const end = await play(audio, text, { cancelled, onEnd: () => !cancelled() && set({ text: null }) });
    if (!cancelled()) stopClips = end;
  } catch {
    if (!cancelled()) onFail();
  }
}

function sayWithPhone(text, lang) {
  if (!hasEngine()) return set({ text: null, noVoice: true });
  const synth = window.speechSynthesis;
  const voice = voiceFor(lang);
  // An empty list only means the voices are still loading; a list without this language means there is none.
  if (!voice && synth.getVoices().length > 0) return set({ text: null, noVoice: true });
  set({ text, noVoice: false });
  const mine = turn;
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
    u.onerror = (e) => e.error !== "interrupted" && e.error !== "canceled" && mine === turn && done();
    synth.speak(u);
  });
}

export function useSpeech() {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (hasEngine()) window.speechSynthesis.getVoices(); // starts loading the list, so the first tap finds it
  }, []);
  return s;
}
