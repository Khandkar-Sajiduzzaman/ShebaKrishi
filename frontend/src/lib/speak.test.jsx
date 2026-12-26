import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";
import { toNotes } from "../components/Taka";
import { clock12, isOpen } from "./hubTime";

const me = { id: "F-101", en: "Rahim Uddin", bn: "রহিম উদ্দিন", village: "Saturia", hub: { id: "H-1", name: "Saturia Hub", opens: "07:00", closes: "13:00" } };
const crop = (id, en, bn, fairPrice, paikarOffer, advice) => ({ id, en, bn, fairPrice, paikarOffer, advice, history: [], forecast: [] });
const crops = [crop("tomato", "Tomato", "টমেটো", 38, 30, "hold"), crop("mango", "Mango", "আম", 80, 66, "sell")];

let spoken, voices;
beforeEach(() => {
  spoken = [];
  voices = [{ lang: "en-US" }, { lang: "bn_BD" }];
  vi.stubEnv("VITE_API_URL", "http://x.test");
  vi.stubGlobal("fetch", async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("/me") ? me : crops) }));
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(text) { this.text = text; } });
  vi.stubGlobal("speechSynthesis", { getVoices: () => voices, cancel: vi.fn(), speak: (u) => spoken.push(u) });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("read aloud", () => {
  it("tapping a crop picture changes the price and reads price, gain and advice in Bangla", async () => {
    localStorage.setItem("lang", "bn");
    const { user } = renderAt("/farmer", { as: "farmer" });
    await user.click(await screen.findByRole("button", { name: "আম" }));
    expect(screen.getByText("৮০")).toBeInTheDocument();
    const text = spoken.map((u) => u.text).join(" ");
    expect(text).toContain("আজকের ন্যায্য দাম প্রতি কেজি ৮০ টাকা।");
    expect(text).toContain("কেজিতে ১৪ টাকা বেশি");
    expect(text).toContain("এখনই বিক্রি করুন");
    expect(spoken.every((u) => u.lang === "bn-BD" && u.voice.lang === "bn_BD")).toBe(true);
  });

  it("reads Bangla with our clips even when the phone lists a Bangla voice, and with that voice only when the clips fail", async () => {
    voices = [{ lang: "bn-IN", name: "Natural India" }, { lang: "bn-BD", name: "Plain" }, { lang: "bn-BD", name: "Nabanita Online (Natural)" }];
    const session = { type: "auto" };
    Object.defineProperty(navigator, "audioSession", { value: session, configurable: true });
    vi.stubGlobal("AudioContext", class { resume() {} });
    const play = vi.fn(async () => () => {});
    vi.doMock("./voice", () => ({ play }));
    const { say, stop } = await import("./speak");
    await say("আজকের দাম।", "bn");
    expect(play).toHaveBeenCalledTimes(1);
    expect(spoken).toEqual([]);
    expect(session.type).toBe("playback"); // heard on an iPhone that is switched to silent

    play.mockRejectedValueOnce(new Error("offline"));
    await say("আজকের দাম।", "bn");
    expect(spoken[0].voice.name).toBe("Nabanita Online (Natural)");
    stop();
    vi.doUnmock("./voice");
    delete navigator.audioSession;
  });

  it("the Listen button turns into Stop until the last sentence ends", async () => {
    const { user } = renderAt("/farmer", { as: "farmer" });
    await user.click(await screen.findByRole("button", { name: "Listen: Tomato" }));
    expect(screen.getByRole("button", { name: "Stop: Tomato" })).toBeInTheDocument();
    spoken.at(-1).onend();
    expect(await screen.findByRole("button", { name: "Listen: Tomato" })).toBeInTheDocument();
  });

  it("says so when the phone has no Bangla voice, instead of reading Bangla with an English one", async () => {
    localStorage.setItem("lang", "bn");
    voices = [{ lang: "en-US" }];
    const { user } = renderAt("/farmer", { as: "farmer" });
    await user.click(await screen.findByRole("button", { name: "শুনুন: টমেটো" }));
    expect(spoken).toEqual([]);
    expect(await screen.findByText(/এই ফোনে বাংলা কণ্ঠ নেই/)).toBeInTheDocument();
  });
});

it("splits an amount into the notes you would be handed", () => {
  const plain = (n) => toNotes(n).map(({ value, count }) => [value, count]);
  expect(plain(38)).toEqual([[20, 1], [10, 1], [5, 1], [2, 1], [1, 1]]);
  expect(plain(4000)).toEqual([[1000, 4]]);
  expect(plain(0)).toEqual([]);
  for (const n of [1, 99, 1234.4, 23360]) expect(toNotes(n).reduce((s, x) => s + x.value * x.count, 0)).toBe(Math.round(n));
});

it("opens and closes the hub on Bangladesh time", () => {
  const at = (utc) => isOpen("07:00", "13:00", new Date(`2026-12-24T${utc}Z`));
  expect(at("00:59:00")).toBe(false); // 06:59 in Dhaka
  expect(at("01:00:00")).toBe(true);
  expect(at("06:59:00")).toBe(true);
  expect(at("07:00:00")).toBe(false); // 13:00
  expect(["00:30", "07:00", "12:00", "13:00"].map(clock12)).toEqual(["12:30 AM", "7:00 AM", "12:00 PM", "1:00 PM"]);
});
