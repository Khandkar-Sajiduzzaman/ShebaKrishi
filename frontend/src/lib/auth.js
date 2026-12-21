// Minimal login state from localStorage. Login.jsx saves "sk_token"; no token means mock mode.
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
