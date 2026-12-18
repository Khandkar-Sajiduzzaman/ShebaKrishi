import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// Who is logged in. The token stays under "sk_token" as a plain string, so lib/auth.js and
// useBuyerToken keep working. The user and the expiry time live under "sk_user".
const TOKEN = "sk_token";
const USER = "sk_user";

// Where each role lands after login. Backend role names: farmer, hub_agent, buyer, admin.
export const HOME = { farmer: "/farmer", hub_agent: "/hub", buyer: "/buyer", admin: "/admin" };

const read = () => {
  try {
    const token = localStorage.getItem(TOKEN);
    const saved = JSON.parse(localStorage.getItem(USER) ?? "null");
    if (token && saved?.user && Date.parse(saved.expiresAt) > Date.now()) return { token, ...saved };
  } catch {
    // storage blocked or the saved text is damaged: act as logged out
  }
  return null;
};

const SessionContext = createContext({ session: null, login() {}, logout() {} });
export const useSession = () => useContext(SessionContext);

export function SessionProvider({ children }) {
  const [session, setSession] = useState(read);

  // `res` is the answer of POST /auth/otp/verify: { token, expiresAt, user }.
  const login = useCallback((res) => {
    try {
      localStorage.setItem(TOKEN, res.token);
      localStorage.setItem(USER, JSON.stringify({ user: res.user, expiresAt: res.expiresAt }));
    } catch {
      // storage blocked: the login lasts until the page is closed
    }
    setSession({ token: res.token, user: res.user, expiresAt: res.expiresAt });
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN);
      localStorage.removeItem(USER);
    } catch {
      // nothing saved, nothing to remove
    }
    setSession(null);
  }, []);

  // Log out by itself when the token runs out. shortcut: a timer longer than 24 days fires at once; tokens last 12 to 24 hours.
  useEffect(() => {
    if (!session) return;
    const id = setTimeout(logout, Math.max(0, Date.parse(session.expiresAt) - Date.now()));
    return () => clearTimeout(id);
  }, [session, logout]);

  const value = useMemo(() => ({ session, login, logout }), [session, login, logout]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
