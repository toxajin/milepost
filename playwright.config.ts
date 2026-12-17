import { defineConfig } from '@playwright/test';
const baseURL = process.env.MILEPOST_BASE_URL || 'http://127.0.0.1:3000';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
export default defineConfig({
  testDir: 'e2e',
  timeout: 45000,
  workers: 1,
  use: {
    baseURL,
    browserName: 'chromium',
    launchOptions: executablePath ? { executablePath } : {},
    screenshot: 'only-on-failure',
  },
  webServer:
    process.env.MILEPOST_E2E_EXTERNAL === '1'
      ? undefined
      : {
          command: 'node scripts/start.mjs',
          url: baseURL + '/api/dashboard',
          timeout: 90000,
          reuseExistingServer: false,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 6000 },
        },
});
