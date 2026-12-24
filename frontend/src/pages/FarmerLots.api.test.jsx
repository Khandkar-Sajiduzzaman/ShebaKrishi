import { screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

// Shape from the real GET /farmers/me/lots (saved under _verify/dec16-p4/backend-real-run.txt).
const lot = { id: "L-1001", crop: "tomato", grade: "B", kg: 85.0, price: null, paikar: null, status: "graded", date: "2026-12-16", payout: null };

const serve = (lots) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => lots })));

beforeEach(() => vi.stubEnv("VITE_API_URL", "http://x.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("shows a lot that has no price yet as 'Waiting for the hub's price', not as 0 or NaN", async () => {
  serve([lot]);
  renderAt("/farmer/lots", { as: "farmer" });
  expect(await screen.findByText("Tomato")).toBeInTheDocument();
  expect(screen.getAllByText("Waiting for the hub's price")).toHaveLength(2); // the 30-day total and the lot row
  expect(screen.getByText("Dec 16, 85 kg")).toBeInTheDocument();
  expect(screen.getByText("Graded")).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/NaN/);
});

it("adds up only the lots that have a price", async () => {
  serve([lot, { ...lot, id: "L-1002", kg: 100, price: 40, paikar: 30, status: "paid" }]);
  renderAt("/farmer/lots", { as: "farmer" });
  expect(await screen.findByText("Paid")).toBeInTheDocument();
  expect(screen.getAllByText(/4,000/)).not.toHaveLength(0); // 100 kg x 40, the unpriced 85 kg adds nothing
});

it("says so when the farmer has no lots", async () => {
  serve([]);
  renderAt("/farmer/lots", { as: "farmer" });
  expect(await screen.findByText(/No lots yet/)).toBeInTheDocument();
});

it("does not count money still on the way as paid", async () => {
  serve([
    { ...lot, id: "L-1002", kg: 100, price: 40, paikar: 30, status: "paid" },
    { ...lot, id: "L-1003", kg: 50, price: 40, paikar: 30, status: "inOrder" },
  ]);
  renderAt("/farmer/lots", { as: "farmer" });
  const headline = await screen.findByText("Paid to you so far");
  expect(headline.parentElement.textContent).toMatch(/4,000/);
  expect(screen.queryByText(/6,000/)).not.toBeInTheDocument();
  expect(screen.getByText(/on the way/i).textContent).toMatch(/2,000/);
});
