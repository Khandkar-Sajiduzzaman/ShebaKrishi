import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderAt } from "./test/render";

// Leaflet needs a real layout engine; the map itself is a third-party render.
vi.mock("./components/RouteMap", () => ({ default: () => <div data-testid="route-map" /> }));

const pages = [
  ["/", /Brinjal leaves a Bogura haat at ৳12/],
  ["/farmer", "Good morning, Rahim"],
  ["/farmer/lots", "My lots"],
  ["/hub", "Saturia Hub"],
  ["/hub/lots/L-1048", "Quality grade"],
  ["/buyer", "Fresh from Manikganj hubs"],
  ["/buyer/orders/ORD-2291", "Order ORD-2291"],
  ["/admin", "Manikganj pilot, December"],
];

describe("routes", () => {
  it.each(pages)("%s renders its page", async (path, heading) => {
    renderAt(path);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    expect(screen.getByText(/sample data/)).toBeInTheDocument();
  });

  it("sends an unknown path to the overview", async () => {
    renderAt("/nowhere");
    expect(await screen.findByRole("heading", { level: 1, name: /Brinjal leaves a Bogura haat/ })).toBeInTheDocument();
  });
});

describe("demo path", () => {
  it.each([
    ["/farmer", "/hub"],
    ["/farmer/lots", "/hub"],
    ["/hub/lots/L-1048", "/buyer"],
    ["/buyer", "/buyer/orders/ORD-2291"],
    ["/buyer/orders/ORD-2291", "/admin"],
    ["/admin", "/"],
  ])("%s links on to %s", async (from, to) => {
    renderAt(from);
    const next = await screen.findByRole("link", { name: /Next in the demo/ });
    expect(next).toHaveAttribute("href", to);
  });

  it("the four numbered steps on the overview open the right pages", async () => {
    renderAt("/");
    await screen.findByRole("heading", { level: 2, name: "The demo, step by step" });
    const steps = document.querySelector("ol");
    const hrefs = within(steps).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/farmer", "/hub", "/buyer", "/buyer/orders/ORD-2291"]);
  });
});

describe("header", () => {
  it("marks the current role and offers a skip link", async () => {
    renderAt("/buyer");
    await screen.findByRole("heading", { level: 1 });
    const roles = screen.getByRole("navigation", { name: "Roles" });
    expect(within(roles).getByRole("link", { name: "Buyer" })).toHaveAttribute("aria-current", "page");
    expect(within(roles).getByRole("link", { name: "Farmer" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
  });

  it("switches farmer screens to Bangla, with Bangla digits", async () => {
    const { user } = renderAt("/farmer");
    await screen.findByRole("heading", { level: 1, name: "Good morning, Rahim" });
    await user.click(screen.getByRole("button", { name: "Switch to Bangla" }));
    expect(screen.getByRole("heading", { level: 1, name: "শুভ সকাল, রহিম" })).toBeInTheDocument();
    expect(screen.getByText("৩৮")).toBeInTheDocument(); // tomato fair price ৳38
    expect(screen.getByText("সেবাকৃষি")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "আমার লট" }));
    expect(await screen.findByText(/^৩ ডিসে, ৮৫ কেজি/)).toBeInTheDocument();
  });
});
