import { defineConfig } from "@playwright/test";

// Opnameconfig voor de productvideo's. We maken per spec een eigen context met
// recordVideo (zie lib/record.ts), dus de video-opties hier zijn bewust leeg —
// belangrijk is de webServer (start de Vite-dev-server in demo-modus) en de
// sequentiële uitvoering voor nette opnames.
export default defineConfig({
  testDir: "./specs",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: [["list"]],
  use: {
    viewport: { width: 1920, height: 1080 },
    baseURL: "http://localhost:1420",
  },
  webServer: {
    command: "pnpm --dir .. dev",
    url: "http://localhost:1420",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
