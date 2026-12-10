/* eslint-disable no-unused-vars -- Page used as type in params */
import { Page, expect } from '@playwright/test';

/**
 * Test utilities for Service Accounts E2E tests.
 * Pattern adapted from learning-resources:
 * https://github.com/RedHatInsights/learning-resources/blob/master/playwright/test-utils.ts
 */

export const SERVICE_ACCOUNTS_URL = '/iam/service-accounts';

/**
 * Prevents inconsistent cookie prompting that is problematic for UI testing.
 */
export async function disableCookiePrompt(page: Page): Promise<void> {
  await page.route('**/*', async (route, request) => {
    const hostname = new URL(request.url()).hostname;
    if (hostname === 'trustarc.com' || hostname.endsWith('.trustarc.com')) {
      await route.abort();
    } else {
      await route.continue();
    }
  });
}

/**
 * Fails with an actionable message when the page is the Akamai "Preprod
 * Lockdown: Access Denied" interstitial rather than the app or SSO.
 *
 * This means the request reached the upstream console without being allowed
 * through the lockdown — usually a baseURL pointing at the upstream console
 * instead of the dev proxy, or a proxy route that is missing so the request
 * fell through to the catch-all.
 */
export async function assertNotLockedDown(page: Page): Promise<void> {
  await expect(
    page.locator('text=Lockdown'),
    'Preprod Lockdown page received - check baseURL and dev proxy routes'
  ).toHaveCount(0);
}

/**
 * Performs SSO login using Red Hat Keycloak form.
 * Uses label-based selectors (matching learning-resources) for stability.
 */
export async function login(
  page: Page,
  user: string,
  password: string
): Promise<void> {
  await assertNotLockedDown(page);

  await page.getByLabel('Red Hat login').first().fill(user);
  await page.getByRole('button', { name: 'Next' }).click();

  await page.getByLabel('Password').first().fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByText('Invalid login')).not.toBeVisible();
}

/**
 * Ensures the user is logged in. Navigates to root, checks for existing session,
 * and performs SSO login only when needed.
 */
export async function ensureLoggedIn(page: Page): Promise<void> {
  await disableCookiePrompt(page);
  await page.goto('/', { waitUntil: 'load', timeout: 60000 });

  // Check this before anything else. A lockdown/error interstitial has no SSO
  // form, so every assertion below it fails with an unrelated "element not
  // found" instead of naming the real problem.
  await assertNotLockedDown(page);

  const loggedIn = await page.getByText('Hi,').isVisible();

  if (!loggedIn) {
    const user = process.env.E2E_USER;
    const password = process.env.E2E_PASSWORD;

    if (!user || !password) {
      throw new Error(
        'E2E_USER and E2E_PASSWORD required for authenticated tests'
      );
    }

    await page.waitForLoadState('load');
    await expect(page.locator('#username-verification')).toBeVisible();
    await login(page, user, password);
    await page.waitForLoadState('load');
    await expect(page.getByText('Invalid login')).not.toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Add widgets' }),
      'dashboard not displayed'
    ).toBeVisible({ timeout: 30000 });

    const acceptAllButton = page.getByRole('button', { name: 'Accept all' });
    if (await acceptAllButton.isVisible()) {
      await acceptAllButton.click();
    }
  }
}
