import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

const later = (h) => new Date(Date.now() + h * 3600_000).toISOString();
// What the login page saves: sk_token as plain text, the user and expiry under sk_user.
const loginAs = (role, expiresAt = later(12)) => {
  localStorage.setItem("sk_token", "tok-1");
  localStorage.setItem("sk_user", JSON.stringify({ user: { id: "U-1", role, lang: "en", hubId: null }, expiresAt }));
};
const farmerApi = async (url) => ({
  ok: true,
  status: 200,
  json: async () => {
    if (String(url).endsWith("/farmers/me")) return { id: "F-101", en: "Rahim Uddin", bn: "রহিম", village: "Saturia", hub: { id: "H-1", name: "Saturia Hub", opens: "07:00", closes: "13:00" } };
    if (String(url).endsWith("/hubs/me/today")) return { lots: 0, kg: 0, farmers: 0 };
    return [];
  },
});
// The farmer page asks the server for /farmers/me and /crops once it opens; the hub page for /hubs/me/*.
beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "http://api.test"); // unset, useLive never fetches
  vi.stubGlobal("fetch", farmerApi);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const h1 = (name) => screen.findByRole("heading", { level: 1, name });

describe("RequireRole", () => {
  it("sends a visitor with no login to /login", async () => {
    renderAt("/farmer");
    expect(await h1("Log in")).toBeInTheDocument();
  });

  it("leaves /demo open without a login", async () => {
    renderAt("/demo/hub");
    expect(await h1("Saturia Hub")).toBeInTheDocument();
  });

  it("lets the right role in", async () => {
    loginAs("farmer");
    renderAt("/farmer");
    expect(await h1("Good morning, Rahim Uddin")).toBeInTheDocument();
  });

  it("sends a farmer who opens /hub back to /farmer", async () => {
    loginAs("farmer");
    renderAt("/hub");
    expect(await h1("Good morning, Rahim Uddin")).toBeInTheDocument();
  });

  it("sends a logged-in user who opens /login to their own page", async () => {
    loginAs("hub_agent");
    renderAt("/login");
    await screen.findByRole("button", { name: "Grade this lot" }); // the hub page has finished loading
    expect(screen.getByRole("heading", { level: 1, name: "Hub desk" })).toBeInTheDocument();
  });

  it("treats an expired login as logged out", async () => {
    loginAs("farmer", new Date(Date.now() - 1000).toISOString());
    renderAt("/farmer");
    expect(await h1("Log in")).toBeInTheDocument();
  });

  it("Log out clears the login and returns to /login", async () => {
    loginAs("farmer");
    const { user } = renderAt("/farmer");
    await h1("Good morning, Rahim Uddin");
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(await h1("Log in")).toBeInTheDocument();
    expect(localStorage.getItem("sk_token")).toBeNull();
    expect(localStorage.getItem("sk_user")).toBeNull();
  });
});
