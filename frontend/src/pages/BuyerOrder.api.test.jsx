import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

vi.mock("../components/RouteMap", () => ({ default: () => <div data-testid="route-map" /> }));

const h1 = (name) => screen.findByRole("heading", { level: 1, name });
const json = (status, body) => ({ ok: status < 400, status, json: async () => body });

const order = {
  id: "ORD-77", buyer: "Green Bowl", crop: "tomato", grade: "A", kg: 200, price: 46, state: "placed",
  pool: [{ farmer: "Rahim Uddin", hub: "Saturia Hub", kg: 200, lot: "L-1" }],
  split: { totalPoisha: 920000, farmersPoisha: 800000, hubPoisha: 20000, deliveryPoisha: 40000, platformPoisha: 60000 },
  timeline: [{ time: "7:30 AM", label: "Order placed", done: true, current: true }],
  route: { done: [[23.9, 90.0]], todo: [[23.9, 90.0], [23.8, 90.4]], hubs: [{ name: "Saturia Hub", pos: [23.9, 90.0] }], van: [23.9, 90.0], buyer: { name: "Green Bowl", pos: [23.8, 90.4] } },
};

function stub(crops) {
  vi.stubGlobal("fetch", vi.fn(async (url) => {
    if (url.endsWith("/orders/ORD-77")) return json(200, order);
    if (url.endsWith("/crops")) return json(200, crops);
    return json(404, {});
  }));
}

beforeEach(() => vi.stubEnv("VITE_API_URL", "http://x.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("live buyer order Dhaka wholesale comparison", () => {
  it("uses the live /crops wholesale, not the static demo ৳52", async () => {
    stub([{ id: "tomato", en: "Tomato", bn: "টমেটো", dhakaWholesale: 49.61 }]);
    renderAt("/buyer/orders/ORD-77", { as: "buyer" });
    await h1("Order ORD-77");
    expect(await screen.findByText(/less than Dhaka wholesale at ৳49\.61\/kg/)).toBeInTheDocument();
    expect(screen.queryByText(/৳52\/kg/)).not.toBeInTheDocument();
  });

  it("hides the line when the live Dhaka price is missing", async () => {
    stub([{ id: "tomato", en: "Tomato", bn: "টমেটো", dhakaWholesale: null }]);
    renderAt("/buyer/orders/ORD-77", { as: "buyer" });
    await h1("Order ORD-77");
    await screen.findByText(/kg Tomato/); // /crops resolved (name flips from the "tomato" fallback)
    expect(screen.queryByText(/less than Dhaka wholesale/)).not.toBeInTheDocument();
  });

  it("labels the pool, hubs and timeline from the live order, not fixed demo counts", async () => {
    stub([{ id: "tomato", en: "Tomato", bn: "টমেটো", dhakaWholesale: 49.61 }]);
    renderAt("/buyer/orders/ORD-77", { as: "buyer" });
    await h1("Order ORD-77");
    expect(await screen.findByText("Pooled from 1 lots")).toBeInTheDocument();
    expect(screen.getByText("1 hubs")).toBeInTheDocument();
    expect(screen.queryByText("Pooled from 4 lots")).not.toBeInTheDocument();
    expect(screen.getByText("Delivery timeline")).toBeInTheDocument();
    expect(screen.queryByText(/Delivery run ORD-77/)).not.toBeInTheDocument();
    expect(screen.getByText("L-1")).toBeInTheDocument(); // per-lot trace visible to the buyer
  });

  it("stamps the live delivered row with the server's clock time, not a blank", async () => {
    const delivered = { ...order, state: "delivered", deliveredAt: "6:42 AM" };
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.endsWith("/orders/ORD-77")) return json(200, delivered);
      if (url.endsWith("/crops")) return json(200, [{ id: "tomato", en: "Tomato", bn: "টমেটো", dhakaWholesale: 49.61 }]);
      return json(404, {});
    }));
    renderAt("/buyer/orders/ORD-77", { as: "buyer" });
    await h1("Order ORD-77");
    expect(await screen.findByText("Delivered. ৳8,000 due to 1 farmers")).toBeInTheDocument();
    expect(screen.getByText("6:42 AM")).toBeInTheDocument();
  });

  it("counts distinct farmers and the order's kg in the payout strings, not fixed 4 / 200", async () => {
    const small = {
      ...order, kg: 50, state: "delivered", deliveredAt: "6:42 AM",
      pool: [
        { farmer: "Rahim Uddin", hub: "Saturia Hub", kg: 30, lot: "L-1" },
        { farmer: "Amena Begum", hub: "Saturia Hub", kg: 20, lot: "L-2" },
      ],
      split: { totalPoisha: 230000, farmersPoisha: 200000, hubPoisha: 5000, deliveryPoisha: 10000, platformPoisha: 15000 },
    };
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.endsWith("/orders/ORD-77")) return json(200, small);
      if (url.endsWith("/crops")) return json(200, [{ id: "tomato", en: "Tomato", bn: "টমেটো", dhakaWholesale: 49.61 }]);
      return json(404, {});
    }));
    renderAt("/buyer/orders/ORD-77", { as: "buyer" });
    await h1("Order ORD-77");
    expect(await screen.findByText("Delivered. ৳2,000 due to 2 farmers")).toBeInTheDocument();
    expect(screen.getByText(/their share of the 50 kg/)).toBeInTheDocument();
    expect(screen.queryByText(/4 farmers/)).not.toBeInTheDocument();
    expect(screen.queryByText(/200 kg/)).not.toBeInTheDocument();
  });

  it("names the real farmer count in the confirm dialog", async () => {
    const small = {
      ...order, kg: 50,
      pool: [
        { farmer: "Rahim Uddin", hub: "Saturia Hub", kg: 30, lot: "L-1" },
        { farmer: "Amena Begum", hub: "Saturia Hub", kg: 20, lot: "L-2" },
      ],
      split: { totalPoisha: 230000, farmersPoisha: 200000, hubPoisha: 5000, deliveryPoisha: 10000, platformPoisha: 15000 },
    };
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.endsWith("/orders/ORD-77")) return json(200, small);
      if (url.endsWith("/crops")) return json(200, [{ id: "tomato", en: "Tomato", bn: "টমেটো", dhakaWholesale: 49.61 }]);
      return json(404, {});
    }));
    renderAt("/buyer/orders/ORD-77", { as: "buyer" });
    await h1("Order ORD-77");
    fireEvent.click(screen.getByRole("button", { name: "Confirm delivery" }));
    expect(await screen.findByText("This authorises ৳2,000 to 2 farmers. It cannot be undone.")).toBeInTheDocument();
  });
});