import { afterEach, describe, expect, it, vi } from "vitest";
import { dict } from "../i18n";
import { ApiError } from "./api";
import { explainOrderError, newIdempotencyKey, placeOrder } from "./orders";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// The same {x} filling useLang().t does, in English.
const t = (key, vars) => dict.en[key].replace(/\{(\w+)\}/g, (_, k) => vars[k]);

describe("newIdempotencyKey", () => {
  it("gives a new uuid every time", () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(UUID);
    expect(newIdempotencyKey()).not.toBe(a);
  });

  it("still works where crypto.randomUUID is missing (http on a LAN address)", () => {
    vi.stubGlobal("crypto", { getRandomValues: (a) => a.fill(7) });
    expect(newIdempotencyKey()).toMatch(UUID);
  });
});

describe("placeOrder against the API", () => {
  it("POSTs /orders with the token and the Idempotency-Key header", async () => {
    vi.stubEnv("VITE_API_URL", "http://x.test");
    const f = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ id: "ORD-9" }) });
    vi.stubGlobal("fetch", f);
    const o = await placeOrder({ crop: "tomato", grade: "A", kg: 100, token: "tok", idempotencyKey: "key-1" });
    expect(o).toEqual({ id: "ORD-9" });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("http://x.test/api/v1/orders");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ crop: "tomato", grade: "A", kg: 100 });
    expect(init.headers).toMatchObject({ Authorization: "Bearer tok", "Idempotency-Key": "key-1" });
  });
});

describe("explainOrderError", () => {
  const err = (code, details, status = 409) => new ApiError(status, code, "m", details);

  it("says how much is left when stock ran short", () => {
    expect(explainOrderError(err("insufficient_supply", { availableKg: 120 }), t)).toBe("Only 120 kg is left of this lot.");
  });

  it("shows the new price when the price changed", () => {
    expect(explainOrderError(err("price_changed", { price: 48 }), t)).toContain("৳48 per kg");
  });

  it("asks the buyer to split an order that is too big", () => {
    expect(explainOrderError(err("over_capacity", {}), t)).toBe(dict.en["order.err.capacity"]);
  });

  it("has a sentence for a lost connection, a missing login, and anything else", () => {
    expect(explainOrderError(new ApiError(0, "network_error"), t)).toBe(dict.en["order.err.network"]);
    expect(explainOrderError(err("unauthorized", {}, 401), t)).toBe(dict.en["order.err.auth"]);
    expect(explainOrderError(err("boom", {}, 500), t)).toBe(dict.en["order.err.generic"]);
    expect(explainOrderError(undefined, t)).toBe(dict.en["order.err.generic"]);
  });
});
