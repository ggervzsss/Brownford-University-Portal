import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  use: {
    baseURL: process.env.PORTAL_URL || "http://localhost:3000",
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  timeout: 60000,
});
