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

it("does not call the live screen disconnected, and names the figures that are still sample", async () => {
  serve({ "/admin/runs": runs, "/admin/models/metrics": models });
  renderAt("/admin", { as: "admin" });
  expect(await screen.findByText("RUN-7")).toBeInTheDocument();
  expect(screen.queryByText(/not connected to the server/)).not.toBeInTheDocument();
  expect(screen.getByText(/KPIs, the weekly chart and the hubs table are sample figures/)).toBeInTheDocument();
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
