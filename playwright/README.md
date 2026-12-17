# Service Accounts E2E Tests

This directory contains end-to-end tests for the service-accounts application using Playwright.

## Getting Started

### Installation

```bash
# Install dependencies (including Playwright)
npm install

# Install Playwright browsers
npx playwright install --with-deps chromium
```

### Running Tests Locally

```bash
# Run all tests
npm run test:playwright

# Run tests in UI mode (interactive)
npx playwright test --ui

# Run tests in headed mode (see the browser)
npx playwright test --headed

# Run specific test file
npx playwright test playwright/hello-world.spec.ts

# Run tests in debug mode
npx playwright test --debug
```

## Test Structure

```
playwright/
├── README.md                 # This file
├── hello-world.spec.ts       # Basic skeleton tests
├── service-accounts.spec.ts  # Service Accounts UI test plan
├── setup/global-setup.ts     # Thin wrapper around shared SSO authentication
└── test-utils.ts             # App path and shared cookie helper export
```

## Writing Tests

### Basic Test Template

```typescript
import { expect, test } from '@playwright/test';

test.describe('Feature Name', () => {
  test('should do something', async ({ page }) => {
    await page.goto('/iam/service-accounts');
    // Your test code here
  });
});
```

### Available Environment Variables

These are automatically provided by the Konflux E2E pipeline:

- `PLAYWRIGHT_BASE_URL` - Base URL for the test environment
- `HCC_ENV_URL` - HCC environment URL (used for baseURL in Konflux)
- `E2E_USER` - Test user credentials
- `E2E_PASSWORD` - Test user password
- `E2E_BASE_URL` - Alternative base URL
- `E2E_HCC_ENV_URL` - HCC environment URL
- `E2E_STAGE_ACTUAL_HOSTNAME` - Stage hostname

### Best Practices

1. **Use descriptive test names**: Start with "should" for clarity
2. **Wait for elements**: Use Playwright's auto-waiting features
3. **Avoid hard-coded waits**: Use `waitForLoadState`, `waitForSelector`, etc.
4. **Keep tests independent**: Each test should be able to run standalone
5. **Use page object models**: For complex pages, create helper classes
6. **Use shared authentication**: Let `@redhat-cloud-services/playwright-test-auth` global setup handle SSO login and session reuse. Never add or modify repo-specific login, password-entry, cookie-auth, or storage-state code.

### Shared Authentication (Required)

The shared `@redhat-cloud-services/playwright-test-auth` package owns Red Hat SSO credential entry. When `E2E_USER` and `E2E_PASSWORD` are available, `playwright/setup/global-setup.ts` follows insights-chrome's pattern: it waits for the user menu, login form, or proxy error state, calls the shared `login()` helper if needed, and saves the authenticated browser state. Playwright reuses `playwright/.auth/user.json` for each test; that file is git-ignored.

Tests may call the shared `disableCookiePrompt()` utility before navigation. Do not create another `login()` or `ensureLoggedIn()` helper, change password field selectors or typing, or implement local authentication workarounds. Send authentication issues to the shared `frontend-test-utils` package so one fix serves every repo.

Set `E2E_USER` and `E2E_PASSWORD` using your preferred local secret manager before running authenticated tests.

```bash
npm run test:playwright
```

To run and observe a single test, add the test file, grep, and `--headed` flags:

```bash
npm run test:playwright -- playwright/service-accounts.spec.ts --grep "TC-02" --headed
```

## CI/CD Integration

These tests run automatically in the Konflux pipeline on every pull request. The pipeline:

1. Builds the application container
2. Starts the app sidecar (serves assets on port 8000)
3. Starts the proxy sidecar (routes requests)
4. Runs Playwright tests against the test environment
5. Reports results back to the PR

## Resources

- [Playwright Documentation](https://playwright.dev)
- [Playwright Best Practices](https://playwright.dev/docs/best-practices)
- [Learning Resources Example](https://github.com/RedHatInsights/learning-resources/tree/main/playwright)
- [Konflux E2E Pipeline Docs](https://github.com/RedHatInsights/frontend-experience-docs/blob/master/pages/testing/e2e-pipeline.md)
