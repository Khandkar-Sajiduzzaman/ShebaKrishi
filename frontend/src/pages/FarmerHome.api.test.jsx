import { screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import mock from "../demo/crops.json";
import { renderAt } from "../test/render";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("shows the price from GET /crops when the API answers", async () => {
  vi.stubEnv("VITE_API_URL", "http://x.test");
  const crop = { ...mock[0], id: "tomato", fairPrice: 5100 }; // same shape as GET /crops
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [crop] }));
  renderAt("/farmer", { as: "farmer" });
  expect(await screen.findByText(/5,100/)).toBeInTheDocument();
});

it("keeps the mock crops when the API is down", async () => {
  vi.stubEnv("VITE_API_URL", "http://x.test");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
  renderAt("/farmer", { as: "farmer" });
  expect(await screen.findByRole("heading", { level: 1, name: "Good morning, Rahim" })).toBeInTheDocument();
});
