import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

// Buyer filters and stock limits, and the hub's weight check, against server-shaped answers.
const lot = (crop, grade, kg) => ({ id: `${crop}-${grade}`, crop, grade, kg, farmers: 2, hubs: 1, price: 46, gradedAt: new Date().toISOString() });
const answers = {
  "/offers": [lot("tomato", "A", 200), lot("mango", "A", 80), lot("mango", "B", 60)],
  "/hubs/me/today": { lots: 0, kg: 0, farmers: 0 },
  "/hubs/me/farmers": [{ id: "F-101", en: "Rahim Uddin", bn: "রহিম উদ্দিন", village: "Saturia" }],
};

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "http://x.test");
  vi.stubGlobal("fetch", async (url) => {
    const { pathname, searchParams } = new URL(url);
    const body = answers[pathname.replace("/api/v1", "")] ?? [];
    // The server does the filtering: /offers?crop=mango&grade=B
    const wanted = Array.isArray(body) ? body.filter((o) => [...searchParams].every(([k, v]) => o[k] === v)) : body;
    return { ok: true, status: 200, json: async () => wanted };
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("buyer filters by produce and grade, and an empty result is explained", async () => {
  const { user } = renderAt("/buyer", { as: "buyer" });
  expect(await screen.findAllByRole("button", { name: "Order" })).toHaveLength(3);
  const pick = (group, name) => user.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));
  await pick("Produce", "Mango");
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Order" })).toHaveLength(2));
  await pick("Grade", "Grade B");
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Order" })).toHaveLength(1));
  await pick("Produce", "Papaya");
  expect(await screen.findByText(/No lots match these filters today/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Order" })).not.toBeInTheDocument();
});

it("buyer cannot order more than the stock", async () => {
  const { user } = renderAt("/buyer", { as: "buyer" });
  const [qty] = await screen.findAllByRole("spinbutton", { name: "Quantity in kg" });
  await user.clear(qty);
  await user.type(qty, "250");
  await user.click(screen.getAllByRole("button", { name: "Order" })[0]);
  expect(screen.getByText("Enter 10 to 200 kg, in steps of 10.")).toBeInTheDocument();
  expect(qty).toHaveAttribute("aria-invalid", "true");
});

it("hub refuses a weight outside 1 to 5,000 kg", async () => {
  const { user } = renderAt("/hub", { as: "hub_agent" });
  const kg = await screen.findByRole("spinbutton", { name: "Weight (kg)" });
  for (const bad of ["0", "5500"]) {
    await user.clear(kg);
    await user.type(kg, bad);
    await user.click(screen.getByRole("button", { name: /Grade this lot/ }));
    expect(screen.getByText("Enter a weight from 1 to 5,000 kg.")).toBeInTheDocument();
    expect(kg).toHaveAttribute("aria-invalid", "true");
  }
});
