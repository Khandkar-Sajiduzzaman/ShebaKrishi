import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

// The shapes below are what the real backend sent (saved under _verify/dec16-p4/backend-real-run.txt).
const me = { id: "F-101", en: "Rahim Uddin", bn: "রহিম উদ্দিন", village: "Saturia", hub: { id: "H-1", name: "Saturia Hub", distanceKm: null, opens: "07:00", closes: "13:00" } };
const noPrice = (id, en) => ({ id, en, bn: en, color: "#000", fairPrice: null, paikarOffer: null, dhakaWholesale: null, advice: null, history: [], forecast: [], priceDate: null, stale: true });
const seeded = [noPrice("tomato", "Tomato"), noPrice("mango", "Mango")];
const priced = { ...noPrice("tomato", "Tomato"), fairPrice: 38, paikarOffer: 30, advice: "hold", stale: false,
  history: [{ day: "2026-12-09", actual: 34 }, { day: "2026-12-10", actual: 35 }],
  forecast: [{ day: "2026-12-11", forecast: 36, low: 35, high: 37 }, { day: "2026-12-12", forecast: 37, low: 35, high: 38 }] };

let calls;
// `answers` maps a path to [status, body]; anything else is 404.
function server(answers) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url, init) => {
    const path = String(url).replace("http://x.test/api/v1", "");
    calls.push({ path, auth: init?.headers?.Authorization });
    const [status, body] = answers[path] ?? [404, { error: { code: "not_found" } }];
    return { ok: status < 400, status, json: async () => body };
  }));
}

beforeEach(() => vi.stubEnv("VITE_API_URL", "http://x.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("live farmer home", () => {
  it("greets the farmer by name and shows the hub, asking /crops for that hub", async () => {
    server({ "/farmers/me": [200, me], "/crops?hub=H-1": [200, [priced, noPrice("mango", "Mango")]] });
    renderAt("/farmer", { as: "farmer" });
    expect(await screen.findByRole("heading", { level: 1, name: "Good morning, Rahim Uddin" })).toBeInTheDocument();
    expect(screen.getByText("Saturia Hub, open 07:00 to 13:00")).toBeInTheDocument();
    expect(screen.getByText(/38/)).toBeInTheDocument();
    expect(calls.map((c) => c.path)).toEqual(["/farmers/me", "/crops?hub=H-1"]);
    expect(calls.every((c) => c.auth === "Bearer tok-1")).toBe(true);
    expect(screen.queryByRole("link", { name: "Directions" })).not.toBeInTheDocument();
  });

  it("shows hold advice from the live crop, without a fixed day count or percentage", async () => {
    server({ "/farmers/me": [200, me], "/crops?hub=H-1": [200, [priced]] });
    renderAt("/farmer", { as: "farmer" });
    expect(await screen.findByText("Hold for a better price")).toBeInTheDocument();
    expect(screen.getByText("Tomatoes keep 3 to 4 days in shade.")).toBeInTheDocument();
    expect(screen.queryByText(/11%/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hold 3 days/)).not.toBeInTheDocument();
  });

  it("says 'No price yet' instead of crashing when the seeded database has no prices", async () => {
    server({ "/farmers/me": [200, me], "/crops?hub=H-1": [200, seeded] });
    renderAt("/farmer", { as: "farmer" });
    expect(await screen.findByText("The hub has not set a price yet")).toBeInTheDocument();
    expect(screen.getByText("No forecast yet for this crop.")).toBeInTheDocument();
  });

  it("draws the chart when the crop has history, with server dates", async () => {
    server({ "/farmers/me": [200, me], "/crops?hub=H-1": [200, [priced]] });
    renderAt("/farmer", { as: "farmer" });
    expect(await screen.findByText("Dec 12", { exact: false })).toBeInTheDocument();
  });

  it("offers a retry when the server cannot be reached, and loads after it", async () => {
    server({ "/farmers/me": [200, me], "/crops?hub=H-1": [200, seeded] });
    const up = fetch;
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new TypeError("down")).mockImplementation(up));
    const { user } = renderAt("/farmer", { as: "farmer" });
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Good morning, Rahim Uddin"));
  });

  it("logs out and goes to /login when the server says 401", async () => {
    server({ "/farmers/me": [401, { error: { code: "unauthorized" } }] });
    renderAt("/farmer", { as: "farmer" });
    expect(await screen.findByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
    expect(localStorage.getItem("sk_token")).toBeNull();
  });
});
