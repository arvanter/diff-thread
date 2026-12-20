import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './test/e2e',
  testMatch: '**/*.e2e.ts',
  reporter: 'list',
  forbidOnly: true,
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
