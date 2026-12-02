import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";
export default defineConfig({
  plugins: [react()],
  // The installed version, shown in the page and compared with the newest release by "Check for updates".
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { proxy: { "/api": "http://localhost:8787" } },
});
