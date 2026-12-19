import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, apiEnabled } from "./api";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const reply = (status, body) => vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });

describe("api", () => {
  it("is off when VITE_API_URL is empty", () => {
    vi.stubEnv("VITE_API_URL", "");
    expect(apiEnabled()).toBe(false);
  });

  it("calls /api/v1 with the Bearer token", async () => {
    vi.stubEnv("VITE_API_URL", "http://x.test/");
    const f = reply(200, [{ id: "tomato" }]);
    vi.stubGlobal("fetch", f);
    expect(await api("/crops", { token: "abc" })).toEqual([{ id: "tomato" }]);
    expect(f.mock.calls[0][0]).toBe("http://x.test/api/v1/crops");
    expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer abc");
  });

  it("sends extra headers next to the token and the JSON content type", async () => {
    vi.stubEnv("VITE_API_URL", "http://x.test");
    const f = reply(201, { id: "ORD-1" });
    vi.stubGlobal("fetch", f);
    await api("/orders", { method: "POST", body: { kg: 10 }, token: "abc", headers: { "Idempotency-Key": "k-1" } });
    expect(f.mock.calls[0][1].headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer abc",
      "Idempotency-Key": "k-1",
    });
  });

  it("sends a FormData body as is, with no JSON content type", async () => {
    vi.stubEnv("VITE_API_URL", "http://x.test");
    const f = reply(201, { id: "L-1" });
    vi.stubGlobal("fetch", f);
    const form = new FormData();
    form.append("kg", "85");
    await api("/lots", { method: "POST", body: form, token: "abc" });
    expect(f.mock.calls[0][1].body).toBe(form);
    expect(f.mock.calls[0][1].headers).toEqual({ Authorization: "Bearer abc" });
  });

  it("sends no extra headers when none are given", async () => {
    vi.stubEnv("VITE_API_URL", "http://x.test");
    const f = reply(200, []);
    vi.stubGlobal("fetch", f);
    await api("/crops");
    expect(f.mock.calls[0][1].headers).toEqual({});
  });

  it("turns the backend error body into an ApiError", async () => {
    vi.stubEnv("VITE_API_URL", "http://x.test");
    vi.stubGlobal("fetch", reply(400, { error: { code: "invalid_code", message: "m", details: {} } }));
    await expect(api("/auth/otp/verify", { method: "POST", body: {} })).rejects.toMatchObject({ status: 400, code: "invalid_code" });
  });

  it("reports an unreachable server as network_error", async () => {
    vi.stubEnv("VITE_API_URL", "http://x.test");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await api("/crops").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe("network_error");
  });
});
