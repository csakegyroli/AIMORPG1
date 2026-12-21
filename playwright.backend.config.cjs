const { devices } = require("@playwright/test");

module.exports = {
  testDir: "./e2e",
  testMatch: "backend-foundation.spec.cjs",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: "test-results/backend-foundation-e2e",
  use: {
    baseURL: "http://127.0.0.1:3000",
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run start --prefix server",
      url: "http://127.0.0.1:4000/api/system/health",
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        ...process.env,
        NODE_ENV: "test",
        PORT: "4000",
        WEB_ORIGIN: "http://127.0.0.1:3000",
        DATABASE_URL: process.env.DATABASE_URL,
      },
    },
    {
      command: "npm run dev -- --hostname 127.0.0.1",
      url: "http://127.0.0.1:3000",
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: "1",
        NEXT_PUBLIC_API_URL: "http://127.0.0.1:4000",
      },
    },
  ],
};
