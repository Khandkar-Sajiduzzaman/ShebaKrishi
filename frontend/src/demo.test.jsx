import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "./test/render";

vi.mock("./components/RouteMap", () => ({ default: () => <div data-testid="route-map" /> }));

// The API is configured and the network is down: the demo must work, and must not even try.
let fetchSpy;
beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "http://x.test");
  fetchSpy = vi.fn().mockRejectedValue(new TypeError("down"));
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const demoPages = ["/demo/farmer", "/demo/farmer/lots", "/demo/hub", "/demo/hub/lots/L-1048", "/demo/buyer", "/demo/buyer/orders/ORD-2291", "/demo/buyer/orders/new?crop=tomato&grade=A&kg=200", "/demo/admin"];

describe("/demo", () => {
  it.each(demoPages)("%s renders with the server down and never calls it", async (path) => {
    renderAt(path);
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Demo: sample data. Nothing you do here is saved. Log in to use the real app.")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("keeps the visitor inside /demo when they click through", async () => {
    const { user } = renderAt("/demo/buyer");
    await screen.findByRole("heading", { level: 1, name: "Fresh from Manikganj hubs" });
    await user.click(screen.getByRole("link", { name: "Farmer" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Good morning, Rahim" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Next in the demo/ })).toHaveAttribute("href", "/demo/hub");
  });

  it("/demo on its own opens the first demo screen", async () => {
    renderAt("/demo");
    expect(await screen.findByRole("heading", { level: 1, name: "Good morning, Rahim" })).toBeInTheDocument();
  });

  it("offers Log in on the demo banner", async () => {
    renderAt("/demo/farmer");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByRole("status")).toContainElement(screen.getByRole("link", { name: "Log in" }));
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });
});

describe("a logged-in screen that still has sample figures", () => {
  it("names them instead of calling the whole screen sample, and has no demo links", async () => {
    renderAt("/admin", { as: "admin" });
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByText(/KPIs, the weekly chart and the hubs table are sample figures/)).toBeInTheDocument();
    expect(screen.queryByText(/still shows sample data/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Next in the demo/ })).not.toBeInTheDocument();
  });
});
