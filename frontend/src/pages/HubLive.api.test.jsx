import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

// Shapes from the real server (saved under _verify/dec16-p4/backend-real-run.txt).
const farmers = [
  { id: "F-101", en: "Rahim Uddin", bn: "রহিম উদ্দিন", village: "Saturia" },
  { id: "F-102", en: "Karim Mia", bn: "", village: "Saturia" },
];
const today = { lots: 3, kg: 255, farmers: 2 };
const lot = {
  id: "L-1001", state: "graded", status: "graded", farmerId: "F-101", hubId: "H-1", crop: "tomato", weightG: 85000,
  grade: "B", farmerPricePoisha: null, photoUrl: null,
  gradeResult: { modelVersion: "stub-0", grade: "B", confidence: 0.75, probabilities: { A: 0.15, B: 0.75, C: 0.1 }, cropCheck: null, photoQuality: null, checks: [], decidedBy: null, reason: null },
};

const reply = (status, body) => () => [status, body];
let calls;
// answers: "path" or "METHOD path" -> body; use reply(status, body) for a non-200 answer
const serve = (answers) => {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    const path = String(url).replace("http://x.test/api/v1", "");
    calls.push({ path, init });
    const a = answers[`${init.method ?? "GET"} ${path}`] ?? answers[path];
    const [status, body] = typeof a === "function" ? a(init) : [200, a];
    return { ok: status < 400, status, json: async () => body };
  }));
};
const base = { "/hubs/me/farmers": farmers, "/hubs/me/today": today, "/hubs/me/sell-requests": [] };
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "lot.jpg", { type: "image/jpeg" });
const post = () => calls.find((c) => c.init.method === "POST");

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "http://x.test");
  globalThis.URL.createObjectURL = vi.fn(() => "blob:photo");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("hub: record a lot (logged in)", () => {
  it("shows the server's farmers and today's figures, with no sample banner", async () => {
    serve(base);
    renderAt("/hub", { as: "hub_agent" });
    expect(await screen.findByRole("option", { name: "Rahim Uddin, F-101" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Karim Mia, F-102" })).toBeInTheDocument();
    expect(screen.getByText("255")).toBeInTheDocument();
    expect(screen.queryByText(/not connected to the server/)).not.toBeInTheDocument();
    expect(calls.every((c) => c.init.headers.Authorization === "Bearer tok-1")).toBe(true);
  });

  it("lists farmers who want to sell, with their phone, and fills the form when one arrives", async () => {
    const wants = { farmer: farmers[1], phone: "+8801711000102", crop: "mango", kg: 120, date: "2026-12-25" };
    serve({ ...base, "/hubs/me/sell-requests": [wants], "POST /lots": reply(400, { error: { code: "x" } }) });
    const { user } = renderAt("/hub", { as: "hub_agent" });
    expect(await screen.findByRole("link", { name: "Call Karim Mia" })).toHaveAttribute("href", "tel:+8801711000102");
    await user.click(screen.getByRole("button", { name: "Take in 120 kg of Mango from Karim Mia" }));
    expect(screen.getByLabelText("Weight (kg)")).toHaveFocus();
    await user.upload(screen.getByLabelText(/Take or upload a photo/), jpeg());
    await user.click(screen.getByRole("button", { name: "Grade this lot" }));
    const { body } = post().init;
    expect([body.get("farmerId"), body.get("crop"), body.get("kg")]).toEqual(["F-102", "mango", "120"]);
  });

  it("still records lots when the sell list cannot load", async () => {
    serve({ ...base, "/hubs/me/sell-requests": reply(500, { error: { code: "x" } }) });
    renderAt("/hub", { as: "hub_agent" });
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grade this lot" })).toBeEnabled();
  });

  it("will not send a lot without a photo", async () => {
    serve(base);
    const { user } = renderAt("/hub", { as: "hub_agent" });
    await user.click(await screen.findByRole("button", { name: "Grade this lot" }));
    expect(await screen.findByText("Add a photo of the lot first.")).toBeInTheDocument();
    expect(post()).toBeUndefined();
  });

  it("uploads the lot as multipart with one id in the body and the Idempotency-Key, then shows the grade", async () => {
    serve({ ...base, "POST /lots": reply(201, { id: "L-1001", state: "graded", status: "graded" }), "/lots/L-1001": lot });
    const { user } = renderAt("/hub", { as: "hub_agent" });
    await user.upload(await screen.findByLabelText(/Take or upload a photo/), jpeg());
    await user.click(screen.getByRole("button", { name: "Grade this lot" }));

    expect(await screen.findByText(/Final grade/)).toBeInTheDocument();
    const { init } = post();
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.headers["Content-Type"]).toBeUndefined();
    expect(init.headers["Idempotency-Key"]).toBe(init.body.get("clientLotId"));
    expect(init.body.get("clientLotId")).toMatch(/^[A-Za-z0-9-]{8,40}$/);
    expect([init.body.get("farmerId"), init.body.get("crop"), init.body.get("kg")]).toEqual(["F-101", "tomato", "85"]);
    expect(init.body.get("photo").name).toBe("lot.jpg");
    expect(screen.getByText(/Model confidence:/)).toHaveTextContent("75%"); // 0.75 from the server, shown as a percent
    expect(document.body.textContent).not.toMatch(/NaN/);
  });

  it("shows the server's error code and retries with the same key", async () => {
    serve({ ...base, "POST /lots": reply(400, { error: { code: "photo_not_jpeg", message: "x" } }) });
    const { user } = renderAt("/hub", { as: "hub_agent" });
    await user.upload(await screen.findByLabelText(/Take or upload a photo/), jpeg());
    await user.click(screen.getByRole("button", { name: "Grade this lot" }));
    expect(await screen.findByText(/Could not save the lot \(photo_not_jpeg\)/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Grade this lot" }));
    await waitFor(() => expect(calls.filter((c) => c.init.method === "POST")).toHaveLength(2));
    const keys = calls.filter((c) => c.init.method === "POST").map((c) => c.init.headers["Idempotency-Key"]);
    expect(keys[0]).toBe(keys[1]);
  });

  it("sends the user to /login when the login has run out", async () => {
    serve({ ...base, "POST /lots": reply(401, { error: { code: "invalid_token" } }) });
    const { user } = renderAt("/hub", { as: "hub_agent" });
    await user.upload(await screen.findByLabelText(/Take or upload a photo/), jpeg());
    await user.click(screen.getByRole("button", { name: "Grade this lot" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Log in" })).toBeInTheDocument();
    expect(localStorage.getItem("sk_token")).toBeNull();
  });

  it("says so when the hub has no farmers yet", async () => {
    serve({ ...base, "/hubs/me/farmers": [] });
    renderAt("/hub", { as: "hub_agent" });
    expect(await screen.findByText("No farmers are registered at this hub yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grade this lot" })).toBeDisabled();
  });
});

describe("hub: lot result (logged in)", () => {
  it("explains a lot that needs a second look", async () => {
    serve({ "/lots/L-1002": { ...lot, id: "L-1002", state: "needs_review", status: "needs_review", grade: null, gradeResult: { ...lot.gradeResult, grade: null, reason: "crop_mismatch" } } });
    renderAt("/hub/lots/L-1002", { as: "hub_agent" });
    expect(await screen.findByText(/AI detected a different or unknown crop/)).toBeInTheDocument();
  });

  it("asks for another photo when the photo is blurry", async () => {
    serve({ "/lots/L-1003": { ...lot, id: "L-1003", state: "recorded", status: "waiting", grade: null, photoIssue: "photo_too_blurry", gradeResult: { modelVersion: "stub-0", grade: null, confidence: null, probabilities: null, photoQuality: { issue: "photo_too_blurry" }, checks: null, reason: null } } });
    renderAt("/hub/lots/L-1003", { as: "hub_agent" });
    expect(await screen.findByText(/too blurry/)).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();
  });

  it("says so, with a retry, when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    renderAt("/hub/lots/L-1001", { as: "hub_agent" });
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
