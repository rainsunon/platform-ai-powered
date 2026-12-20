/// <reference types="vitest/config" />

import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": import.meta.dirname + "/src",
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      // The FastAPI backend serves /api on port 8000 (Docker or uvicorn).
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./tests/setup.ts"],
    css: false,
    include: ["tests/**/*.spec.{ts,tsx}"],
    restoreMocks: true,
  },
})
