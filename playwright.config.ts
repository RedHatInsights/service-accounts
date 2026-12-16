import { defineConfig, devices } from '@playwright/test';

const hasE2ECredentials = Boolean(
  process.env.E2E_USER && process.env.E2E_PASSWORD
);
const baseURL =
  process.env.PLAYWRIGHT_BASE_URL ||
  process.env.HCC_ENV_URL ||
  process.env.E2E_HCC_ENV_URL ||
  process.env.E2E_BASE_URL ||
  'http://localhost:1337';
const usesLocalDevServer = [
  'http://localhost:1337',
  'http://127.0.0.1:1337',
].includes(new URL(baseURL).origin);

/**
 * Playwright configuration for service-accounts E2E tests
 *
 * Environment variables:
 * - HCC_ENV_URL: HCC environment URL (used in CI/Konflux)
 * - E2E_BASE_URL: Alternative base URL
 * - E2E_USER: Test user credentials
 * - E2E_PASSWORD: Test user password
 */
export default defineConfig({
  testDir: './playwright',
  globalSetup: hasE2ECredentials
    ? './playwright/setup/global-setup.ts'
    : undefined,

  // Maximum time one test can run (increased for stage environment)
  timeout: 120 * 1000,

  // Test configuration
  // These tests mutate the same stage organization, so run them sequentially.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,

  // Reporter configuration
  reporter: [['html'], ['list']],
  expect: {
    timeout: 15 * 1000,
  },

  // Shared settings for all projects
  use: {
    // Base URL for navigation
    // Explicit Playwright proxy URL takes precedence over the upstream HCC URL.
    // Locally: uses localhost
    baseURL,

    // Collect trace on first retry of failed test
    trace: 'on-first-retry',

    // Screenshot on failure
    screenshot: 'only-on-failure',

    // Video on failure
    video: 'retain-on-failure',

    // Required for Konflux (stage.foo.redhat.com uses HTTPS with self-signed cert)
    ignoreHTTPSErrors: true,

    // Increased timeouts for stage environment
    navigationTimeout: 60 * 1000,
    actionTimeout: 30 * 1000,
    // Authentication is performed once by the shared global setup.
    storageState: hasE2ECredentials
      ? 'playwright/.auth/user.json'
      : undefined,
  },

  // Configure projects for different browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Development server configuration (for local testing)
  webServer: !process.env.CI && usesLocalDevServer
    ? {
        command: 'npm start',
        url: 'http://localhost:1337',
        reuseExistingServer: true,
        timeout: 120 * 1000,
      }
    : undefined,
});
