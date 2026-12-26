// The Bangla voice pack: short clips joined into sentences, so a phone without a Bangla voice can still read aloud.
// Only the clips of the sentence being read are fetched. scripts/make_voice.py makes them.
import clips from "./voiceClips.json";
import { latin } from "./phone";

const phrases = Object.keys(clips).filter((k) => k[0] !== "#").sort((a, b) => b.length - a.length); // longest first
const PARTS = [[10_000_000, "#10000000"], [100_000, "#100000"], [1000, "#1000"]]; // crore, lakh, thousand

// 1250 -> one, thousand, two hundred, fifty
function count(n) {
  const out = [];
  for (const [size, name] of PARTS) {
    if (n >= size) out.push(...count(Math.floor(n / size)), name);
    n %= size;
  }
  if (n >= 100) out.push(`#${Math.floor(n / 100) * 100}`);
  if (n % 100 || !out.length) out.push(`#${n % 100}`);
  return out;
}

// The text as a list of clip keys and pauses (seconds), or null when some word has no clip.
export function plan(text) {
  const out = [];
  let rest = latin(text);
  while (rest) {
    const gap = /^[\s,।.!?-]+/.exec(rest)?.[0];
    if (gap) {
      out.push(/[।.!?]/.test(gap) ? 0.35 : gap.includes(",") ? 0.15 : 0);
      rest = rest.slice(gap.length);
      continue;
    }
    const hit = phrases.find((p) => rest.startsWith(latin(p)) && !/^[\p{L}\p{M}]/u.test(rest.slice(p.length)));
    const time = /^(\d{1,2}):(\d{2})/.exec(rest);
    const number = /^(\d+(?:,\d+)*)(?:\.(\d+))?/.exec(rest);
    if (hit) {
      out.push(hit);
      rest = rest.slice(hit.length);
    } else if (time) {
      rest = rest.slice(time[0].length);
      out.push(...count(+time[1]), ...(+time[2] ? count(+time[2]) : []));
      if (!/^\s*টা/.test(rest)) out.push("টা");
    } else if (number) {
      out.push(...count(+number[1].replaceAll(",", "")));
      if (number[2]) out.push("#.", ...[...number[2]].map((c) => `#${c}`));
      rest = rest.slice(number[0].length);
    } else return null;
  }
  return out;
}

const loaded = new Map(); // clip key -> Promise<AudioBuffer>
const get = (key) => fetch(`/voice/${clips[key]}.mp3`);
const load = (ctx, key) => {
  if (!loaded.has(key)) {
    const p = get(key)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`voice clip ${r.status}`))))
      .then((data) => ctx.decodeAudioData(data));
    p.catch(() => loaded.delete(key)); // a lost connection may be back on the next tap
    loaded.set(key, p);
  }
  return loaded.get(key);
};

// Into the browser's own store: decoding needs the AudioContext, which only a tap can start.
export const warm = (text) => Promise.all((plan(text) ?? []).filter((s) => typeof s === "string" && !loaded.has(s)).map(get));

// Play `text`. Resolves to a function that stops it; rejects when it cannot be read with the clips.
export async function play(ctx, text, { cancelled, onEnd }) {
  const steps = plan(text);
  if (!steps?.some((s) => typeof s === "string")) throw new Error("no clips for this text");
  const buffers = await Promise.all(steps.map((s) => (typeof s === "string" ? load(ctx, s) : s)));
  if (cancelled()) return () => {};
  let at = ctx.currentTime + 0.05;
  const sources = [];
  for (const b of buffers) {
    if (typeof b === "number") at += b;
    else {
      const source = ctx.createBufferSource();
      source.buffer = b;
      source.connect(ctx.destination);
      source.start(at);
      at += b.duration;
      sources.push(source);
    }
  }
  sources.at(-1).onended = onEnd;
  return () => sources.forEach((s) => s.stop());
}
