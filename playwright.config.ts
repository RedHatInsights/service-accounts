import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for service-accounts E2E tests
 *
 * Environment variables:
 * - PLAYWRIGHT_BASE_URL: URL under test. In Konflux this is the dev proxy
 *   (https://stage.foo.redhat.com:1337/), set from the `e2e-base-url` pipeline
 *   param. Deliberately the only source for baseURL — see below.
 * - E2E_USER: Test user credentials
 * - E2E_PASSWORD: Test user password
 */
export default defineConfig({
  testDir: './playwright',

  // Maximum time one test can run (increased for stage environment)
  timeout: 120 * 1000,

  // Test configuration
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,

  // Reporter configuration
  reporter: [['html'], ['list']],

  // Shared settings for all projects
  use: {
    // Base URL for navigation. In CI/Konflux: PLAYWRIGHT_BASE_URL, set by the
    // pipeline's e2e-base-url param. Locally: the `npm start` dev server below.
    //
    // HCC_ENV_URL / E2E_HCC_ENV_URL are intentionally NOT fallbacks. They name
    // the *upstream* console the dev proxy forwards to, so using one as the
    // target bypasses the proxy and tests deployed stage instead of the image
    // this pipeline built — silently, and only when e2e-base-url goes missing.
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:1337',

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
  },

  // Configure projects for different browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Development server configuration (for local testing)
  webServer: process.env.CI
    ? undefined
    : {
        command: 'npm start',
        url: 'http://localhost:1337',
        reuseExistingServer: !process.env.CI,
        timeout: 120 * 1000,
      },
});
