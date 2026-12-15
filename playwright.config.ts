import { defineConfig } from "@playwright/test";
if (process.getBuiltinModule("fs").existsSync(".env.local"))
  process.loadEnvFile(".env.local");
export default defineConfig({
  testDir: "e2e",
  timeout: 100000,
  expect: { timeout: 20000 },
  use: {
    baseURL: process.env.TEST_URL || "http://localhost:3025",
    trace: "off",
    screenshot: "off",
  },
});
