import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    // Testes herméticos: o .env local (ex.: VITE_AUTH_MODE=local) não pode mudar o resultado da suíte.
    // Os testes do modo local usam vi.stubEnv.
    env: { VITE_AUTH_MODE: "barramento", VITE_EMPRESA_PADRAO: "padrao" },
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}"],
    },
  },
});
