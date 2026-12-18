import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

const later = (h) => new Date(Date.now() + h * 3600_000).toISOString();
// What the login page saves: sk_token as plain text, the user and expiry under sk_user.
const loginAs = (role, expiresAt = later(12)) => {
  localStorage.setItem("sk_token", "tok-1");
  localStorage.setItem("sk_user", JSON.stringify({ user: { id: "U-1", role, lang: "en", hubId: null }, expiresAt }));
};
const h1 = (name) => screen.findByRole("heading", { level: 1, name });

beforeEach(() => vi.stubEnv("VITE_REQUIRE_LOGIN", "true"));
afterEach(() => vi.unstubAllEnvs());

describe("RequireRole (gate on)", () => {
  it("sends a visitor with no login to /login", async () => {
    renderAt("/farmer");
    expect(await h1("Log in")).toBeInTheDocument();
  });

  it("lets the right role in", async () => {
    loginAs("farmer");
    renderAt("/farmer");
    expect(await h1("Good morning, Rahim")).toBeInTheDocument();
  });

  it("sends a farmer who opens /hub back to /farmer", async () => {
    loginAs("farmer");
    renderAt("/hub");
    expect(await h1("Good morning, Rahim")).toBeInTheDocument();
  });

  it("sends a logged-in user who opens /login to their own page", async () => {
    loginAs("hub_agent");
    renderAt("/login");
    expect(await h1("Saturia Hub")).toBeInTheDocument();
  });

  it("treats an expired login as logged out", async () => {
    loginAs("farmer", new Date(Date.now() - 1000).toISOString());
    renderAt("/farmer");
    expect(await h1("Log in")).toBeInTheDocument();
  });

  it("Log out clears the login and returns to /login", async () => {
    loginAs("farmer");
    const { user } = renderAt("/farmer");
    await h1("Good morning, Rahim");
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(await h1("Log in")).toBeInTheDocument();
    expect(localStorage.getItem("sk_token")).toBeNull();
    expect(localStorage.getItem("sk_user")).toBeNull();
  });
});

describe("RequireRole (gate off, the default today)", () => {
  it("lets anyone open /farmer", async () => {
    vi.unstubAllEnvs();
    renderAt("/farmer");
    expect(await h1("Good morning, Rahim")).toBeInTheDocument();
  });
});
