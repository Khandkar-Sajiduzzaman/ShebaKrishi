import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

// Shapes from the real GET /admin/runs and GET /models/metrics.
const runs = { count: 1, runs: [{ id: "RUN-7", hubs: "Saturia", drops: 2, kg: 40, status: "Planned" }] };
const models = {
  forecast: { lgbmSeries: 3, seriesCount: 5 },
  routing: { runCount: 1, kmSavedPct: 12.5 },
};

const serve = (byPath) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      const hit = Object.entries(byPath).find(([p]) => String(url).endsWith(p));
      return hit ? { ok: true, status: 200, json: async () => hit[1] } : { ok: false, status: 404, json: async () => null };
    })
  );

beforeEach(() => vi.stubEnv("VITE_API_URL", "http://x.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("admin dashboard shows the server's runs and model numbers, not the demo JSON", async () => {
  serve({ "/admin/runs": runs, "/admin/models/metrics": models });
  renderAt("/admin", { as: "admin" });
  expect(await screen.findByText("RUN-7")).toBeInTheDocument();
  expect(screen.queryByText("RUN-118")).not.toBeInTheDocument(); // a demo-only run
  expect(await screen.findByText(/3 of 5 price series on LightGBM/)).toBeInTheDocument();
});

it("says so when no run is planned yet", async () => {
  serve({ "/admin/runs": { count: 0, runs: [] }, "/admin/models/metrics": models });
  renderAt("/admin", { as: "admin" });
  expect(await screen.findByText("No delivery runs planned yet.")).toBeInTheDocument();
});

it("does not call the live screen disconnected, and shows no sample figure when the overview is missing", async () => {
  serve({ "/admin/runs": runs, "/admin/models/metrics": models });
  renderAt("/admin", { as: "admin" });
  expect(await screen.findByText("RUN-7")).toBeInTheDocument();
  expect(screen.queryByText(/not connected to the server/)).not.toBeInTheDocument();
  expect(screen.queryByText("412")).not.toBeInTheDocument(); // the demo's active farmers
});

const overview = {
  kpis: { orderValue: 4100, orders: 1, activeFarmers: 2, paidToFarmers: 3500, upliftPct: 25 },
  weekly: [{ week: "2026-12-21", farmer: 35, paikar: 28 }],
  hubs: [{ id: "H-1", name: "Saturia Hub", farmers: 1, kgWeek: 120 }],
};

it("shows the server's own figures for the month and the hubs", async () => {
  serve({ "/admin/overview": overview, "/admin/runs": runs, "/admin/models/metrics": models });
  renderAt("/admin", { as: "admin" });
  expect(await screen.findByText("৳4,100")).toBeInTheDocument();
  expect(screen.getByText("+25%")).toBeInTheDocument();
  expect(screen.getByText("৳3,500")).toBeInTheDocument();
  // One in the runs table, one in the hubs table.
  expect(screen.getAllByRole("cell", { name: "Saturia" })).toHaveLength(2);
  expect(screen.queryByRole("columnheader", { name: "Agent" })).not.toBeInTheDocument();
});

it("says what is missing instead of showing a zero uplift", async () => {
  serve({ "/admin/overview": { ...overview, weekly: [], kpis: { ...overview.kpis, upliftPct: null } },
    "/admin/runs": runs, "/admin/models/metrics": models });
  renderAt("/admin", { as: "admin" });
  expect(await screen.findByText("needs a delivered order and a paikar quote")).toBeInTheDocument();
  expect(screen.getByText(/No tomato orders delivered yet/)).toBeInTheDocument();
});

it("plans today's runs from the dashboard, then shows the server's run", async () => {
  serve({ "/admin/runs/plan": { count: 1, runs: [] }, "/admin/runs": runs, "/admin/models/metrics": models });
  const { user } = renderAt("/admin", { as: "admin" });
  await user.click(await screen.findByRole("button", { name: "Plan today's runs" }));
  await waitFor(() => {
    const posted = fetch.mock.calls.some(([u, o]) => String(u).endsWith("/admin/runs/plan") && o?.method === "POST");
    expect(posted).toBe(true);
  });
  expect(await screen.findByText("RUN-7")).toBeInTheDocument();
});

it("pays farmers for delivered orders and shows who is stuck", async () => {
  const payouts = {
    dueOrders: 1,
    payouts: [{ id: 2, order: "ORD-9", farmer: { en: "Karim Sheikh", bn: "করিম শেখ" }, amount: 6000, state: "needs_attention", reason: "no bKash number or phone" }],
  };
  serve({ "/admin/payouts/run": { paid: 1, needsAttention: 0 }, "/admin/payouts": payouts, "/admin/runs": runs, "/admin/models/metrics": models });
  const { user } = renderAt("/admin", { as: "admin" });
  expect(await screen.findByText("Karim Sheikh")).toBeInTheDocument();
  expect(screen.getByText("Needs a bKash number")).toBeInTheDocument();
  expect(screen.getByText(/bKash is simulated/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Pay farmers" }));
  await waitFor(() =>
    expect(fetch.mock.calls.some(([u, o]) => String(u).endsWith("/admin/payouts/run") && o?.method === "POST")).toBe(true)
  );
});

it("does not offer to pay when nothing is due", async () => {
  serve({ "/admin/payouts": { dueOrders: 0, payouts: [] }, "/admin/runs": runs, "/admin/models/metrics": models });
  renderAt("/admin", { as: "admin" });
  expect(await screen.findByText(/Every delivered order is settled/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pay farmers" })).toBeDisabled();
});
