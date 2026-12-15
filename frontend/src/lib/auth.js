// Minimal login state for the buyer token. The OTP login screen (POST /auth/otp/request, /verify) is not built yet;
// until it is, a token saved under "sk_token" in localStorage is used, and no token means mock mode.
const KEY = "sk_token";

export function useAuth() {
  let token = null;
  try {
    token = globalThis.localStorage?.getItem(KEY) || null;
  } catch {
    // storage blocked (private mode): behave as signed out
  }
  return token ? { token } : null;
}
