import { existsSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dict } from "../i18n";
import clips from "./voiceClips.json";
import { plan } from "./voice";

const words = (text) => plan(text)?.filter((s) => typeof s === "string");

it("has a clip for every Bangla sentence the app reads aloud", () => {
  const slots = { x: "১,২৫০", n: "৩", low: "৩৫", high: "৪২", kg: "৪০", crop: "টমেটো", opens: "সকাল ৭:০০", closes: "দুপুর ১:০০", status: "অর্ডারে আছে" };
  const read = /^(speak\.(?!listen|stop|noVoice)|advice\.|farmer\.(soon|noPrice)$|lots\.(status\.|pricePending$|empty$)|sell\.(told|bring|kilos|cancelled|error)$)/;
  const missing = Object.entries(dict.bn).filter(([key, text]) => read.test(key) && !words(text.replace(/\{(\w+)\}/g, (_, s) => slots[s]))?.length);
  expect(missing).toEqual([]); // changed a sentence? run scripts/make_voice.py
  expect(Object.values(clips).filter((name) => !existsSync(`public/voice/${name}.mp3`))).toEqual([]);
});

it("reads amounts, times and codes the way people say them", () => {
  expect(words("৮০ টাকা।")).toEqual(["৮০ টাকা"]); // one breath, not two clips
  expect(words("হাবে দিলে কেজিতে ৮ টাকা বেশি পাবেন।")).toEqual(["হাবে দিলে কেজিতে", "৮ টাকা", "বেশি পাবেন"]);
  expect(words("১,২৫০ টাকা আসছে।")).toEqual(["#1", "#1000", "#200", "#50", "টাকা আসছে"]);
  expect(words("১,২৫,০০৭")).toEqual(["#1", "#100000", "#25", "#1000", "#7"]);
  expect(words("1500")).toEqual(["#1", "#1000", "#500"]);
  expect(words("০")).toEqual(["#0"]);
  expect(words("৩৮.৫ টাকা")).toEqual(["#38", "#.", "#5", "টাকা"]);
  expect(words("৪, ৮, ২, ৯, ১, ৩.")).toEqual(["#4", "#8", "#2", "#9", "#1", "#3"]);
  expect(words("খুলবে সকাল ৭:৩০ টায়।")).toEqual(["খুলবে", "সকাল", "#7", "#30", "টায়"]);
  expect(words("সকাল ৭:০০ থেকে দুপুর ১:০০-এর মধ্যে নিয়ে আসুন।")).toEqual(["সকাল ৭:০০ থেকে", "দুপুর ১:০০-এর মধ্যে নিয়ে আসুন"]);
  expect(plan("আমার নাম")).toBeNull(); // not "আম" (mango) plus something
});

let started, fetched, speak;
beforeEach(async () => {
  started = [];
  fetched = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
  vi.stubGlobal("fetch", fetched);
  vi.stubGlobal("AudioContext", class {
    currentTime = 0;
    resume() {}
    async decodeAudioData() { return { duration: 1 }; }
    createBufferSource() {
      return { connect() {}, start: (at) => started.push(at), stop() {} };
    }
  });
  vi.resetModules();
  speak = await import("./speak");
});
afterEach(() => vi.unstubAllGlobals());

it("plays the clips of a Bangla sentence one after the other on a phone with no speech engine", async () => {
  expect(speak.canSpeak("bn")).toBe(true);
  expect(speak.canSpeak("en")).toBe(false);
  await speak.say("হাব এখন খোলা। ৮০ টাকা।", "bn");
  expect(fetched).toHaveBeenCalledTimes(2);
  expect(started.map((t) => +t.toFixed(2))).toEqual([0.05, 1.4]);
});

it("a reading that was stopped while its clips were loading stays silent", async () => {
  const saying = speak.say("হাব এখন খোলা।", "bn");
  speak.stop();
  await saying;
  expect(started).toEqual([]);
});

it("falls back to the phone's Bangla voice when the clips cannot be fetched", async () => {
  fetched.mockRejectedValue(new TypeError("offline"));
  const spoken = [];
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(text) { this.text = text; } });
  vi.stubGlobal("speechSynthesis", { getVoices: () => [{ lang: "bn_BD" }], cancel() {}, speak: (u) => spoken.push(u.text) });
  await speak.say("হাব এখন খোলা।", "bn");
  expect(spoken).toEqual(["হাব এখন খোলা।"]);
});
