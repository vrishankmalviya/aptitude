import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : '100%',
  forbidOnly: !!process.env.CI,
  use: { serviceWorkers: 'allow', baseURL: 'http://localhost:4173/aptitude/english/', timezoneId: 'Asia/Kolkata', actionTimeout: 8000 },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: { command: 'pnpm build && pnpm preview --port 4173 --strictPort', url: 'http://localhost:4173/aptitude/english/', reuseExistingServer: !process.env.CI },
});
