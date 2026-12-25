import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";
import { phoneOk, toE164 } from "../lib/phone";

// jsdom has no layout, so the map itself is checked in a real browser. The location button is real.
vi.mock("react-leaflet", () => ({ MapContainer: ({ children }) => <div>{children}</div>, TileLayer: () => null, CircleMarker: () => null, useMapEvents: () => ({}) }));

const ok = (body) => [200, body];
const bad = (status, code) => [status, { error: { code, message: code } }];
let posts;
const serve = (answers) => {
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (url, init = {}) => {
    const path = String(url).replace("http://x.test/api/v1", "");
    if (init.method === "POST") posts.push([path, JSON.parse(init.body)]);
    const [status, body] = answers[`${init.method ?? "GET"} ${path}`] ?? [404, null];
    return { ok: status < 400, status, json: async () => body };
  }));
};
const standAt = (latitude, longitude) => Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (done) => done({ coords: { latitude, longitude } }) } });

beforeEach(() => vi.stubEnv("VITE_API_URL", "http://x.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete navigator.geolocation;
});

it("reads a phone number typed on a Bangla keyboard and refuses one no operator has", () => {
  expect(toE164("০১৭১১-০০০১০১")).toBe("+8801711000101");
  expect(phoneOk(toE164("01711000101"))).toBe(true);
  expect(phoneOk(toE164("01211000101"))).toBe(false);
  expect(phoneOk(toE164("017110001011"))).toBe(false);
});

describe("buyer registers", () => {
  const asked = { "POST /auth/otp/request": ok({ sent: true, retryAfterSec: 60, demoCode: "123456" }) };
  const fill = async (user) => {
    await user.type(await screen.findByLabelText("Mobile number"), "01812345678");
    await user.type(screen.getByLabelText("Business name"), "Kacchi House");
    await user.type(screen.getByLabelText("Delivery address"), "Road 27, Dhanmondi");
    await user.click(await screen.findByRole("button", { name: "Use my location" }));
    await user.click(screen.getByRole("button", { name: "Send code" }));
  };
  const finish = async (user) => {
    await user.type(await screen.findByLabelText("6-digit code"), "১২৩৪৫৬");
    await user.click(screen.getByRole("button", { name: "Register" }));
  };

  it("sends the business and place, then opens the catalogue", async () => {
    standAt(23.7461234, 90.3761234);
    serve({ ...asked, "POST /auth/otp/register-buyer": ok({ token: "tok-9", expiresAt: new Date(Date.now() + 3600_000).toISOString(), user: { id: "U-9", role: "buyer", lang: "bn", hubId: null } }) });
    const { user } = renderAt("/register");
    await fill(user);
    await finish(user);
    await waitFor(() => expect(localStorage.getItem("sk_token")).toBe("tok-9"));
    expect(posts).toEqual([
      ["/auth/otp/request", { phone: "+8801812345678", signup: true }],
      ["/auth/otp/register-buyer", { phone: "+8801812345678", code: "123456", business: "Kacchi House", address: "Road 27, Dhanmondi", lat: 23.74612, lng: 90.37612 }],
    ]);
  });

  it("asks for a place inside Bangladesh before it sends a code", async () => {
    standAt(28.6, 77.2);
    serve(asked);
    const { user } = renderAt("/register");
    await fill(user);
    expect(screen.getByText(/outside Bangladesh/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Tap the map to show where we deliver.");
    expect(posts).toEqual([]);
  });

  it("tells someone who already has an account to log in", async () => {
    standAt(23.7, 90.4);
    serve({ ...asked, "POST /auth/otp/register-buyer": bad(409, "phone_taken") });
    const { user } = renderAt("/register");
    await fill(user);
    await finish(user);
    expect(await screen.findByText(/already has an account/)).toBeInTheDocument();
    expect(localStorage.getItem("sk_token")).toBeNull();
  });
});

describe("hub agent registers a farmer", () => {
  const hub = { "GET /hubs/me/farmers": ok([]), "GET /hubs/me/today": ok({ lots: 0, kg: 0, farmers: 0 }), "GET /hubs/me/sell-requests": ok([]) };
  const open = async (user) => {
    await user.click(await screen.findByRole("button", { name: "Register a new farmer" }));
    const sheet = within(await screen.findByRole("dialog"));
    await user.type(sheet.getByLabelText("Farmer's mobile number"), "01911222333");
    await user.type(sheet.getByLabelText("Name in English"), "Salma Begum");
    await user.type(sheet.getByLabelText("Village"), "Dhankora");
    await user.click(sheet.getByRole("button", { name: "Register farmer" }));
    return sheet;
  };

  it("saves the farmer and picks them for the lot, without clearing the form", async () => {
    serve({ ...hub, "POST /hubs/me/farmers": [201, { id: "F-200", en: "Salma Begum", bn: "", village: "Dhankora" }] });
    const { user } = renderAt("/hub", { as: "hub_agent" });
    await user.clear(await screen.findByLabelText("Weight (kg)"));
    await user.type(screen.getByLabelText("Weight (kg)"), "42");
    await open(user);
    expect(await screen.findByRole("option", { name: "Salma Begum, F-200", hidden: true })).toBeInTheDocument();
    expect(document.querySelector("select[name=farmer]")).toHaveValue("F-200");
    expect(document.getElementById("lot-kg")).toHaveValue(42);
    expect(posts).toEqual([["/hubs/me/farmers", { phone: "+8801911222333", en: "Salma Begum", bn: "", village: "Dhankora" }]]);
  });

  it("says so when the number is taken", async () => {
    serve({ ...hub, "POST /hubs/me/farmers": bad(409, "phone_taken") });
    const { user } = renderAt("/hub", { as: "hub_agent" });
    const sheet = await open(user);
    expect(await sheet.findByText("This number is already registered.")).toBeInTheDocument();
  });
});

describe("admin registers a hub agent", () => {
  const admin = {
    "GET /admin/overview": ok({ kpis: { orderValue: 0, orders: 0, activeFarmers: 0, upliftPct: null, paidToFarmers: 0 }, weekly: [], hubs: [{ id: "H-1", name: "Saturia Hub", farmers: 1, kgWeek: 0 }, { id: "H-2", name: "Singair Hub", farmers: 0, kgWeek: 0 }] }),
    "GET /admin/hub-agents": ok([{ phone: "+8801700000002", hubId: "H-1", hub: "Saturia Hub" }]),
    "POST /admin/hub-agents": [201, { phone: "+8801911222333", hubId: "H-2", hub: "Singair Hub" }],
  };

  it("repeats the number and hub, and saves only after a yes", async () => {
    serve(admin);
    const { user } = renderAt("/admin", { as: "admin" });
    expect(await screen.findByText("+8801700000002")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Agent's mobile number"), "01911222333");
    await user.selectOptions(document.querySelector("select[name=agentHub]"), "H-2");
    await user.click(screen.getByRole("button", { name: "Add agent" }));
    const ask = within(await screen.findByRole("alertdialog"));
    expect(ask.getByText("Add +8801911222333?")).toBeInTheDocument();
    expect(ask.getByText(/at Singair Hub/)).toBeInTheDocument();
    expect(posts).toEqual([]);
    await user.click(ask.getByRole("button", { name: "Add agent" }));
    await waitFor(() => expect(posts).toEqual([["/admin/hub-agents", { phone: "+8801911222333", hubId: "H-2" }]]));
  });
});
