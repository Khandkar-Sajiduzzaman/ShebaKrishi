import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LangProvider } from "../i18n";
import { SessionProvider } from "../lib/session";
import App from "../App";

// Render the whole app at a route, the way a judge would land on it.
// as: "farmer" | "hub_agent" | "buyer" | "admin" starts the test already logged in as that role.
export function renderAt(path, { as } = {}) {
  if (as) {
    localStorage.setItem("sk_token", "tok-1");
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    localStorage.setItem("sk_user", JSON.stringify({ user: { id: "U-1", role: as, lang: "en", hubId: null }, expiresAt }));
  }
  const user = userEvent.setup();
  return {
    user,
    ...render(
      <MemoryRouter initialEntries={[path]}>
        <LangProvider>
          <SessionProvider>
            <App />
          </SessionProvider>
        </LangProvider>
      </MemoryRouter>
    ),
  };
}
