import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "./test/render";

afterEach(() => vi.unstubAllGlobals());

const h1 = (name) => screen.findByRole("heading", { level: 1, name });

describe("routes", () => {
  it("opens the overview at /", async () => {
    renderAt("/");
    expect(await h1(/Skip the three middlemen/)).toBeInTheDocument();
  });

  it.each(["/farmer", "/farmer/lots", "/hub", "/hub/lots/L-1", "/buyer", "/buyer/orders", "/admin"])("%s needs a login", async (path) => {
    renderAt(path);
    expect(await h1("Log in")).toBeInTheDocument();
  });

  it.each(["/nowhere", "/demo/farmer"])("sends the unknown path %s to the overview", async (path) => {
    renderAt(path);
    expect(await h1(/Skip the three middlemen/)).toBeInTheDocument();
  });
});

describe("overview", () => {
  it("offers a visitor the farmer page first, and every role below", async () => {
    renderAt("/");
    expect(await screen.findByRole("link", { name: "I am a farmer" })).toHaveAttribute("href", "/farmer");
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    const roles = screen.getByRole("heading", { level: 2, name: "Who are you?" }).closest("section");
    expect(within(roles).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/farmer", "/hub", "/buyer", "/admin"]);
  });

  it("offers someone logged in only their own page", async () => {
    renderAt("/", { as: "buyer" });
    expect(await screen.findByRole("link", { name: "Open my page" })).toHaveAttribute("href", "/buyer");
    expect(screen.queryByRole("link", { name: "I am a farmer" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Roles" })).getAllByRole("link")).toHaveLength(1);
  });

  it("has a skip link and starts in Bangla on a phone set to Bangla", async () => {
    vi.stubGlobal("navigator", Object.create(navigator, { language: { value: "bn-BD" } }));
    renderAt("/");
    expect(await screen.findByRole("link", { name: "আমি কৃষক" })).toBeInTheDocument();
    expect(document.querySelector('a[href="#main"]')).toBeInTheDocument();
  });
});
