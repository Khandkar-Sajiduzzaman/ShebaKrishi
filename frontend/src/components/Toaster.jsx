import { useEffect } from "react";
import { Toaster as Sonner } from "sonner";
import { toasterReady } from "../lib/toast";

// App-wide toasts in the ShebaKrishi tokens. Fire one with `toast.success("...")` from "sonner".
export default function Toaster() {
  useEffect(() => toasterReady(), []);
  return (
    <Sonner
      position="bottom-center"
      theme="light"
      duration={4000}
      offset={16}
      toastOptions={{ classNames: { description: "text-white/90!" } }}
      style={{
        "--normal-bg": "var(--color-ink)",
        "--normal-text": "var(--color-paper)",
        "--normal-border": "var(--color-ink)",
        "--success-bg": "var(--color-field)",
        "--success-text": "#fff",
        "--success-border": "var(--color-field-2)",
        "--error-bg": "var(--color-khata)",
        "--error-text": "#fff",
        "--error-border": "var(--color-khata)",
        fontFamily: "var(--font-sans)",
      }}
    />
  );
}
