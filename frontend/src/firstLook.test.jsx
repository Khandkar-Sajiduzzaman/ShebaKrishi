import { readFileSync } from "node:fs";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import firstLook from "./firstLook";
import { dict, LangProvider, useLang } from "./i18n";

const early = readFileSync("public/first.js", "utf8");
const html = document.documentElement;

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  delete html.dataset.member;
});

describe("first look", () => {
  it.each([
    ["bn", "en-US", 0],
    ["en", "bn-BD", -360],
    [null, "bn-BD", 0],
    [null, "en-US", -360],
    [null, "en-US", 0],
  ])("first.js picks the app's own language (saved %s, browser %s, offset %i)", (saved, language, offset) => {
    if (saved) localStorage.setItem("lang", saved);
    vi.spyOn(navigator, "language", "get").mockReturnValue(language);
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(offset);
    new Function(early)();
    const picked = html.lang;
    const { result } = renderHook(() => useLang(), { wrapper: LangProvider });
    expect(picked).toBe(result.current.lang);
  });

  it("hides the ready-made words from a signed-in reader", () => {
    localStorage.setItem("sk_token", "x");
    new Function(early)();
    expect(html.dataset.member).toBe("");
  });

  it("writes both languages with links that work before the app does", () => {
    const box = document.createElement("div");
    box.innerHTML = firstLook();
    for (const lang of ["bn", "en"]) {
      const look = box.querySelector(`[lang="${lang}"]`);
      expect(look.textContent).toContain(dict[lang]["home.ctaFarmer"]);
      expect([...look.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/farmer", "/buyer"]);
    }
  });
});
