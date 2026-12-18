import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";
export default defineConfig({
  plugins: [react()],
  // The installed version, shown in the page and compared with the newest release by "Check for updates".
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { proxy: { "/api": "http://localhost:8787" } },
  // Two pages: the public landing page at "/" (plain HTML) and the app at "/app/".
  build: { rollupOptions: { input: { landing: "index.html", app: "app/index.html" } } },
});
