import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:3090',
    headless: true,
  },
  webServer: {
    command: 'npm --workspace apps/web run start',
    url: 'http://127.0.0.1:3090',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
