// The only place the app talks to the backend. Base URL comes from VITE_API_URL (empty = mock mode).
const BASE = () => (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export const apiEnabled = () => BASE() !== "";

// Mirrors the backend error body: {"error": {"code", "message", "details"}}.
export class ApiError extends Error {
  constructor(status, code, message, details = {}) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function api(path, { method = "GET", body, token, headers, responseType } = {}) {
  const multipart = typeof FormData !== "undefined" && body instanceof FormData; // a file upload: the browser sets the multipart Content-Type itself
  let res;
  try {
    res = await fetch(`${BASE()}/api/v1${path}`, {
      method,
      headers: {
        ...(body && !multipart ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers, // extra headers, e.g. Idempotency-Key on POST /orders
      },
      body: multipart ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network_error"); // offline, DNS, CORS: the phone could not reach the server
  }
  if (res.ok && responseType === "blob") return res.blob();
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? "unknown_error", e?.message, e?.details);
  }
  return data;
}
