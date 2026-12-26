import { defineConfig, runnerImport } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The home page's first words, rendered once at build time.
const firstLook = {
  name: "first-look",
  transformIndexHtml: {
    order: "pre",
    async handler(html) {
      if (!html.includes("<!--first-look-->")) return html;
      const { module } = await runnerImport("./src/firstLook.jsx");
      return html.replace("<!--first-look-->", () => module.default());
    },
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), firstLook],
  build: { rollupOptions: { input: ["index.html", "app.html"] } }, // home with its first picture, and the plain shell for every other address
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.js",
    css: false,
    env: { TZ: "UTC" }, // the first-visit language depends on the time zone
  },
});
