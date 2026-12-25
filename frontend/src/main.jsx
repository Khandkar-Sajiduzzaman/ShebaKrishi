import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { LangProvider } from "./i18n";
import { SessionProvider } from "./lib/session";
import App from "./App";
import "./fonts.css";
import "./index.css";

// Data Saver on, or a phone with few cores or little memory: switch to the plain, no-animation look.
const desktop = matchMedia("(min-width: 64rem) and (any-pointer: fine)").matches;
const net = navigator.connection;
if (net?.saveData || (!desktop && (navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2))) {
  document.documentElement.dataset.lite = "";
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <LangProvider>
        <SessionProvider>
          <App />
        </SessionProvider>
      </LangProvider>
    </BrowserRouter>
  </StrictMode>
);
