import { defineConfig, devices } from '@playwright/test';

const externalPreview = process.env.HUMAN_E2E_URL;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: 'list',
  timeout: 60_000,
  use: {
    baseURL: externalPreview ?? 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    launchOptions: {
      ...(process.env.HUMAN_CHROME_PATH || process.platform === 'win32' ? {
        executablePath: process.env.HUMAN_CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      } : {}),
    },
  },
  projects: [
    {
      name: 'desktop-chrome',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: externalPreview ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
