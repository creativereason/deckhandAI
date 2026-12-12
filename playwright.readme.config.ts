import { defineConfig } from "@playwright/test";
import { LOCAL_SCREENSHOT_PORT, screenshotTarget } from "./lib/readme-shots";

// `pnpm screenshots:readme` refreshes the README's screenshots in docs/screenshots/.
// With no SCREENSHOT_URL it starts the app in demo mode with the sample data, so no
// account or real data is needed. SCREENSHOT_URL=<url> shoots a demo that is already running.
const { baseURL, startServer } = screenshotTarget(process.env);

export default defineConfig({
  testDir: "./scripts/readme-screenshots",
  testMatch: "*.shots.ts",
  // One page at a time, so the dev server compiles each route once.
  workers: 1,
  fullyParallel: false,
  timeout: 180_000,
  reporter: "list",
  use: { baseURL },
  webServer: startServer
    ? {
        command: `pnpm exec next dev --port ${LOCAL_SCREENSHOT_PORT}`,
        url: `${baseURL}/login`,
        reuseExistingServer: true,
        timeout: 180_000,
        env: {
          DEMO_MODE: "true",
          DEMO_PERSONA: "design",
          APP_PASSWORD: "screenshots",
          COOKIE_SECRET: "readme-screenshots-cookie-secret-32-chars",
          // NEXT_PUBLIC_DEMO_MODE is left out on purpose: it only adds the "Demo mode" banner.
        },
      }
    : undefined,
});
