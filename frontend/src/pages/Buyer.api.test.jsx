import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

vi.mock("../lib/useBuyerToken", () => ({ useBuyerToken: () => "tok-1" })); // stand-in for the login hook

const h1 = (name) => screen.findByRole("heading", { level: 1, name });
const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
const lot = (o) => ({ id: "tomato-A", crop: "tomato", grade: "A", kg: 200, farmers: 4, hubs: 2, price: 46, gradedAt: new Date().toISOString(), ...o });
const order = { id: "ORD-77", buyer: "Green Bowl", crop: "tomato", grade: "A", kg: 120, price: 46, farmerPrice: 40, deliveryFee: 0, state: "placed",
  pool: [{ farmer: "Rahim Uddin", hub: "Saturia Hub", kg: 120, lot: "L-1" }],
  split: { totalPoisha: 552000, farmersPoisha: 480000, hubPoisha: 12000, deliveryPoisha: 24000, platformPoisha: 36000 } };

// Answers GET /offers from `offers`; answers each POST /orders from `posts`, one reply per call.
function stubApi({ offers, posts = [] }) {
  const f = vi.fn(async (url, init) => {
    if (init.method === "POST") {
      const next = posts.shift();
      if (next instanceof Error) throw next; // a dropped connection
      return next;
    }
    return typeof offers === "function" ? offers() : json(200, offers);
  });
  vi.stubGlobal("fetch", f);
  return { f, posts: () => f.mock.calls.filter(([, init]) => init.method === "POST") };
}

beforeEach(() => vi.stubEnv("VITE_API_URL", "http://x.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("buyer catalogue from GET /offers", () => {
  it("lists the lots the API returns, sends the token, and blocks a lot with no price", async () => {
    const api = stubApi({ offers: [lot(), lot({ id: "mango-B", crop: "mango", grade: "B", kg: 123.5, price: null })] });
    renderAt("/buyer", { as: "buyer" });
    expect(await screen.findAllByText("Photo-graded just now")).toHaveLength(2);
    expect(api.f.mock.calls[0][0]).toBe("http://x.test/api/v1/offers");
    expect(api.f.mock.calls[0][1].headers.Authorization).toBe("Bearer tok-1");
    const [a, b] = screen.getAllByRole("button", { name: "Order" });
    expect(a).toBeEnabled();
    expect(b).toBeDisabled();
    expect(screen.getByText("Price not set yet")).toBeInTheDocument();
    // The fixed demo forecast callout and buyer name stay off the live catalogue.
    expect(screen.queryByText(/Tomato prices are forecast to rise/)).not.toBeInTheDocument();
    expect(screen.getByText("Verified produce at a fair price, delivered across Dhaka.")).toBeInTheDocument();
  });

  it("shows an error with a retry button, then the lots once the retry works", async () => {
    let calls = 0;
    stubApi({ offers: () => (++calls === 1 ? json(500, { error: { code: "boom" } }) : json(200, [lot()])) });
    const { user } = renderAt("/buyer", { as: "buyer" });
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load today's lots");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Order" })).toBeInTheDocument();
  });

  it("explains an empty answer", async () => {
    stubApi({ offers: [] });
    renderAt("/buyer", { as: "buyer" });
    expect(await screen.findByText(/No lots match these filters today/)).toBeInTheDocument();
  });
});

describe("place an order against POST /orders", () => {
  const open = () => renderAt("/buyer/orders/new?crop=tomato&grade=A&kg=200", { as: "buyer" });

  it("blocks a quantity above the stock and keeps the button off", async () => {
    stubApi({ offers: [lot()] });
    const { user } = open();
    await h1("Confirm your order");
    const kg = await screen.findByRole("spinbutton", { name: "Quantity in kg" });
    await user.clear(kg);
    await user.type(kg, "250");
    expect(kg).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Place order" })).toBeDisabled();
  });

  it("keeps one Idempotency-Key for retries, changes it when kg changes, and shows the order on success", async () => {
    const api = stubApi({
      offers: [lot()],
      posts: [
        json(409, { error: { code: "insufficient_supply", message: "m", details: { availableKg: 125 } } }),
        json(409, { error: { code: "insufficient_supply", message: "m", details: { availableKg: 125 } } }),
        json(201, order),
      ],
    });
    const { user } = open();
    const place = await screen.findByRole("button", { name: "Place order" });
    await user.click(place);
    expect(await screen.findByText("Only 125 kg is left of this lot.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Place order" })); // retry, same kg
    await screen.findByText("Only 125 kg is left of this lot.");
    await user.click(screen.getByRole("button", { name: "Order 120 kg instead" })); // kg edit: new attempt
    expect(screen.getByRole("spinbutton", { name: "Quantity in kg" })).toHaveValue(120);
    await user.click(screen.getByRole("button", { name: "Place order" }));

    expect(await h1("Order ORD-77 placed")).toBeInTheDocument();
    expect(screen.getByText("Rahim Uddin")).toBeInTheDocument();
    expect(screen.getByText("5,520")).toBeInTheDocument(); // totalPoisha 552000
    expect(screen.getByRole("link", { name: "Track this order" })).toHaveAttribute("href", "/buyer/orders/ORD-77");

    const sent = api.posts().map(([, init]) => init);
    const key = (i) => sent[i].headers["Idempotency-Key"];
    expect(sent).toHaveLength(3);
    expect(key(0)).toBe(key(1));
    expect(key(2)).not.toBe(key(0));
    expect(JSON.parse(sent[2].body)).toEqual({ crop: "tomato", grade: "A", kg: 120 });
    expect(sent[0].headers.Authorization).toBe("Bearer tok-1");
  });

  it("tells the buyer about a lost connection and allows a retry", async () => {
    stubApi({ offers: [lot()], posts: [new TypeError("down"), json(201, order)] });
    const { user } = open();
    await user.click(await screen.findByRole("button", { name: "Place order" }));
    expect(await screen.findByText(/Retrying will not create a second order/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Place order" }));
    expect(await h1("Order ORD-77 placed")).toBeInTheDocument();
  });
});
