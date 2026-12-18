import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";

const env = loadEnv("test", process.cwd(), "");

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "next/headers": path.resolve(__dirname, "node_modules/next/headers.js")
    }
  },
  test: {
    server: {
      deps: {
        inline: ["@neondatabase/auth"]
      }
    },
    environment: "node",
    include: ["tests/*.test.ts"],
    env: {
      ...env,
      DATABASE_URL: env.TEST_DATABASE_URL || "",
      DATABASE_URL_POOLED: env.TEST_DATABASE_URL || "",
      NEON_AUTH_BASE_URL: "https://auth.invalid/auth",
      NEON_AUTH_COOKIE_SECRET: "test-only-".repeat(5),
      NEON_AUTH_TRUSTED_ORIGIN: "http://localhost:3000",
      NEXT_PUBLIC_APP_URL: ""
    },
    hookTimeout: 30000,
    testTimeout: 30000
  }
});
