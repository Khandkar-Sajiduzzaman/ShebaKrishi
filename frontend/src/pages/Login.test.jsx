import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "../test/render";

const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
const err = (status, code, details = {}) => json(status, { error: { code, message: code, details } });
const later = (h) => new Date(Date.now() + h * 3600_000).toISOString();

// A tiny fake backend: answers POST /auth/otp/request and /auth/otp/verify the way the real one does.
function fakeServer({ role = "farmer", request, verify } = {}) {
  const f = vi.fn(async (url, init) => {
    // the farmer page asks for /farmers/me and /crops after login
    if (!init?.body) return json(200, url.endsWith("/farmers/me") ? { id: "F-101", en: "Rahim Uddin", bn: "রহিম", village: "Saturia", hub: { id: "H-1", name: "Saturia Hub", opens: "07:00", closes: "13:00" } } : []);
    const body = JSON.parse(init.body);
    if (url.endsWith("/auth/otp/request")) return request ?? json(200, { sent: true, retryAfterSec: 60, demoCode: "123456" });
    if (body.code !== "123456") return err(400, "invalid_code");
    return verify ?? json(200, { token: "tok-1", expiresAt: later(12), user: { id: "U-5", role, lang: "bn", hubId: null } });
  });
  vi.stubGlobal("fetch", f);
  return f;
}
// Only the POSTs: after login the farmer page also fetches /crops.
const sent = (f) => f.mock.calls.filter(([, init]) => init?.body).map(([url, init]) => [url.replace("http://x.test/api/v1", ""), JSON.parse(init.body)]);

beforeEach(() => vi.stubEnv("VITE_API_URL", "http://x.test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function askCode(user, number = "01711000101") {
  await user.type(await screen.findByLabelText("Mobile number"), number);
  await user.click(screen.getByRole("button", { name: "Send code" }));
}

describe("login page", () => {
  it("asks for a code with the +880 form of the number and shows the demo code", async () => {
    const f = fakeServer();
    const { user } = renderAt("/login");
    await askCode(user);
    expect(await screen.findByText("Demo code: 123456")).toBeInTheDocument();
    expect(sent(f)).toEqual([["/auth/otp/request", { phone: "+8801711000101" }]]);
    expect(screen.getByRole("button", { name: /Send a new code in 60 s/ })).toBeDisabled();
  });

  it("hints the demo number of the page the visitor was headed to", async () => {
    fakeServer();
    renderAt("/buyer");
    expect(await screen.findByText("Example: 01700000004")).toBeInTheDocument();
  });

  it("shows no demo code when the server sends none", async () => {
    fakeServer({ request: json(200, { sent: true, retryAfterSec: 60 }) });
    const { user } = renderAt("/login");
    await askCode(user);
    await screen.findByLabelText("6-digit code");
    expect(screen.queryByText(/Demo code/)).not.toBeInTheDocument();
  });

  it("refuses a number that is not a Bangladesh mobile before calling the server", async () => {
    const f = fakeServer();
    const { user } = renderAt("/login");
    await askCode(user, "12345");
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a Bangladesh mobile number");
    expect(f).not.toHaveBeenCalled();
  });

  it("a farmer who enters the right code lands on /farmer and the token is saved", async () => {
    const f = fakeServer();
    const { user } = renderAt("/login");
    await askCode(user);
    await user.type(await screen.findByLabelText("6-digit code"), "123456");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Good morning, Rahim Uddin" })).toBeInTheDocument();
    expect(sent(f)[1]).toEqual(["/auth/otp/verify", { phone: "+8801711000101", code: "123456" }]);
    expect(localStorage.getItem("sk_token")).toBe("tok-1");
    expect(JSON.parse(localStorage.getItem("sk_user")).user.role).toBe("farmer");
  });

  it("a wrong code says so and saves nothing", async () => {
    fakeServer();
    const { user } = renderAt("/login");
    await askCode(user);
    await user.type(await screen.findByLabelText("6-digit code"), "000000");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That code is wrong or has expired");
    expect(localStorage.getItem("sk_token")).toBeNull();
  });

  it("starts the resend countdown from retryAfterSec when the server says too many", async () => {
    fakeServer({ request: err(429, "otp_rate_limited", { retryAfterSec: 37 }) });
    const { user } = renderAt("/login");
    await askCode(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Wait 37 s");
  });

  it("tells the user when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    const { user } = renderAt("/login");
    await askCode(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
  });

  it("is in Bangla after the switch", async () => {
    const { user } = renderAt("/login");
    await user.click(await screen.findByRole("button", { name: "Switch to Bangla" }));
    expect(screen.getByRole("heading", { level: 1, name: "লগ ইন" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "কোড পাঠান" })).toBeInTheDocument();
  });
});
