import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { LangProvider } from "./i18n";
import { SessionProvider } from "./lib/session";
import App from "./App";
import "./index.css";

// Few cores, little memory or Data Saver on: switch to the plain, no-animation look.
const net = navigator.connection;
if (navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2 || net?.saveData) {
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
