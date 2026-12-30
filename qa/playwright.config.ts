import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  workers: process.env.CI ? 1 : 2,
  reporter: [
    ["list"],
    ["html", { "outputFolder": "../playwright-report" }],
    ["json", { "outputFile": "results.json" }],
  ],
  use: {
    baseURL: process.env.QA_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    headless: true,
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'Chromium',
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        headless: true,
      },
    },
    {
      name: 'Firefox',
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Firefox'],
        headless: true,
      },
    },
    {
      name: 'WebKit',
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Safari'],
        headless: true,
      },
    },
  ],
});