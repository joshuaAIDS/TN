import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The Python API (backend/server.py) listens on :8000. In development Vite proxies /api to it, so the
// browser only ever talks to one origin (no CORS, and the document-fetcher bridge stays same-origin).
const API = process.env.VITE_API_URL || "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": { target: API, changeOrigin: false } },
  },
  preview: { port: 5173, proxy: { "/api": { target: API } } },
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test-setup.js"] },
});
