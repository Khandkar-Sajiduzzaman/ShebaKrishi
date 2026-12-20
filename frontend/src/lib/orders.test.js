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

describe("placeOrder in mock mode (no VITE_API_URL)", () => {
  it("returns an order in the API shape, with the split adding up", async () => {
    vi.stubEnv("VITE_API_URL", "");
    const o = await placeOrder({ crop: "tomato", grade: "A", kg: 200, idempotencyKey: "k" });
    expect(o).toMatchObject({ id: "ORD-2291", crop: "tomato", grade: "A", kg: 200, price: 46, farmerPrice: 40, state: "placed" });
    expect(o.pool.reduce((sum, p) => sum + p.kg, 0)).toBe(200);
    const s = o.split;
    expect(s.totalPoisha).toBe(920000); // 200 kg x 46 taka
    expect(s.farmersPoisha).toBe(800000); // 200 kg x 40 taka
    expect(s.farmersPoisha + s.hubPoisha + s.deliveryPoisha + s.platformPoisha).toBe(s.totalPoisha);
    expect(o.deliveryFee).toBe(s.deliveryPoisha / 100); // headline fee matches the split, not a stale 0
  });

  it("spreads a smaller order over the same farmers without losing a kg", async () => {
    vi.stubEnv("VITE_API_URL", "");
    const o = await placeOrder({ crop: "tomato", grade: "A", kg: 50, idempotencyKey: "k" });
    expect(o.pool.reduce((sum, p) => sum + p.kg, 0)).toBe(50);
  });

  it("refuses more kg than the lot has, like the server does", async () => {
    vi.stubEnv("VITE_API_URL", "");
    await expect(placeOrder({ crop: "tomato", grade: "A", kg: 210, idempotencyKey: "k" })).rejects.toMatchObject({
      status: 409,
      code: "insufficient_supply",
      details: { availableKg: 200 },
    });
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
