import { api, apiEnabled, ApiError } from "./api";
import market from "../demo/market.json";

// One key per order attempt. The server uses it to turn a retry into the same order, not a second one.
export function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  // randomUUID only exists on https or localhost; a phone on http://192.168.x.x lands here.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant 10xx
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// No backend: build the order the server would, from the mock lot. Same shape as POST /orders.
// shortcut: kg is a whole number here, so no poisha rounding; the real server rounds half-up per allocation.
function mockOrder({ crop, grade, kg }) {
  const offer = market.offers.find((o) => o.crop === crop && o.grade === grade);
  if (!offer || kg > offer.kg) {
    throw new ApiError(409, "insufficient_supply", "Not enough stock", { availableKg: offer?.kg ?? 0 });
  }
  const farmerPrice = market.gradePrices[crop][grade];
  // Spread kg over the four demo farmers in the same shares as the demo order (85/25/60/30 of 200).
  const shares = market.order.pool;
  const pool = shares.map((p) => ({ ...p, kg: Math.floor((kg * p.kg) / 200) }));
  pool[0].kg += kg - pool.reduce((sum, p) => sum + p.kg, 0); // leftover kg goes to the first farmer
  const total = kg * offer.price * 100;
  const farmers = kg * farmerPrice * 100;
  const hubs = kg * 100;
  const delivery = kg * 200;
  return {
    id: market.order.id,
    buyer: market.order.buyer,
    crop,
    grade,
    kg,
    price: offer.price,
    farmerPrice,
    deliveryFee: delivery / 100,
    state: "placed",
    pool: pool.filter((p) => p.kg > 0),
    split: {
      totalPoisha: total,
      farmersPoisha: farmers,
      hubPoisha: hubs,
      deliveryPoisha: delivery,
      platformPoisha: total - farmers - hubs - delivery,
    },
    timeline: [{ time: "Now", label: "Order placed", done: true }],
    route: market.route,
  };
}

export async function placeOrder({ crop, grade, kg, token, idempotencyKey, demo }) {
  if (demo || !apiEnabled()) return mockOrder({ crop, grade, kg });
  return api("/orders", {
    method: "POST",
    body: { crop, grade, kg },
    token,
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

// Turns an ApiError into one plain sentence in the reader's language. t and num come from useLang().
export function explainOrderError(err, t, num = String) {
  const d = err?.details ?? {};
  switch (err?.code) {
    case "insufficient_supply":
      return t("order.err.supply", { kg: num(d.availableKg ?? 0) });
    case "price_changed":
      return t("order.err.price", { price: "৳" + num(d.price) });
    case "over_capacity":
      return t("order.err.capacity");
    case "too_late_to_cancel":
      return t("order.err.tooLate");
    case "network_error":
      return t("order.err.network");
    default:
      return err?.status === 401 || err?.status === 403 ? t("order.err.auth") : t("order.err.generic");
  }
}

export const stateVariant = { placed: "mustard", scheduled: "river", in_transit: "river", delivered: "field", cancelled: "plain" };
