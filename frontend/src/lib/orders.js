import { api } from "./api";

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

export async function placeOrder({ crop, grade, kg, token, idempotencyKey }) {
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
