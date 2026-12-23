import { defineConfig } from '@playwright/test';

// Uses the Chrome that is already installed: CHROME_PATH if set, else the "chrome" channel.
const executablePath = process.env.CHROME_PATH;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  expect: { timeout: 4_000 },
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1000, height: 760 },
    launchOptions: executablePath ? { executablePath } : { channel: 'chrome' },
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
