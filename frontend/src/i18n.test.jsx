import { act, render, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dict, LangProvider, useLang } from "./i18n";

const wrapper = ({ children }) => <LangProvider>{children}</LangProvider>;

describe("dictionary", () => {
  it("has a Bangla string for every English key, and no extras", () => {
    expect(Object.keys(dict.bn).sort()).toEqual(Object.keys(dict.en).sort());
  });

  it("uses the same {placeholders} in both languages", () => {
    const vars = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(dict.en)) expect(vars(dict.bn[key]), key).toEqual(vars(dict.en[key]));
  });
});

describe("useLang", () => {
  it("defaults to English and fills placeholders", () => {
    const { result } = renderHook(() => useLang(), { wrapper });
    expect(result.current.lang).toBe("en");
    expect(result.current.day("Dec 3")).toBe("Dec 3");
    expect(result.current.day("2026-12-03")).toBe("Dec 3"); // the server sends ISO dates
    expect(result.current.t("farmer.gain", { x: "৳8" })).toBe("৳8 more per kg than the paikar offer");
  });

  it("translates data phrases, times and digits in Bangla", () => {
    const { result } = renderHook(() => useLang(), { wrapper });
    act(() => result.current.setLang("bn"));
    expect(result.current.d("Saturia Hub")).toBe("সাটুরিয়া হাব");
    expect(result.current.d("Unknown name 12")).toBe("Unknown name ১২");
    expect(result.current.time("9:10 AM")).toBe("সকাল ৯:১০");
    expect(result.current.time("12:40 PM")).toBe("দুপুর ১২:৪০");
    expect(result.current.time("Now")).toBe("এখন");
  });

  it("falls back to the key when a string is missing", () => {
    const { result } = renderHook(() => useLang(), { wrapper });
    expect(result.current.t("no.such.key")).toBe("no.such.key");
  });

  it("shows Bangla digits and keeps the choice", () => {
    const { result } = renderHook(() => useLang(), { wrapper });
    act(() => result.current.setLang("bn"));
    expect(result.current.num(1250)).toBe("১,২৫০");
    expect(result.current.money(40)).toBe("৳৪০");
    expect(result.current.day("Dec 3")).toBe("৩ ডিসে");
    expect(result.current.day("2026-12-03")).toBe("৩ ডিসে");
    expect(localStorage.getItem("lang")).toBe("bn");
    expect(document.documentElement.lang).toBe("bn");
  });

  it("starts in the stored language on the next visit", () => {
    localStorage.setItem("lang", "bn");
    let seen;
    function Probe() {
      seen = useLang().lang;
      return null;
    }
    render(<Probe />, { wrapper });
    expect(seen).toBe("bn");
  });
});
