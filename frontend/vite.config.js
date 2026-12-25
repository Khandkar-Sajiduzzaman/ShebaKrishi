import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { input: ["index.html", "app.html"] } }, // home with its first picture, and the plain shell for every other address
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.js",
    css: false,
    env: { TZ: "UTC" }, // the first-visit language depends on the time zone
  },
});
