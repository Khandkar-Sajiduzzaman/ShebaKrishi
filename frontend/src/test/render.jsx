import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { LangProvider } from "../i18n";
import App from "../App";

// Render the whole app at a route, the way a judge would land on it.
export function renderAt(path) {
  const user = userEvent.setup();
  return {
    user,
    ...render(
      <MemoryRouter initialEntries={[path]}>
        <LangProvider>
          <App />
        </LangProvider>
      </MemoryRouter>
    ),
  };
}
