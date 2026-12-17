/* eslint-disable no-unused-vars -- FullConfig is used only in a type annotation */
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import type { FullConfig } from '@playwright/test';
import {
  disableCookiePrompt,
  login as sharedLogin,
} from '@redhat-cloud-services/playwright-test-auth';

const AUTH_TIMEOUT = 60_000;
const NAVIGATION_TIMEOUT = 60_000;

async function globalSetup(config: FullConfig): Promise<void> {
  const { storageState, baseURL } = config.projects[0].use;
  const user = process.env.E2E_USER;
  const password = process.env.E2E_PASSWORD;

  if (!storageState || !user || !password) return;

  const browser = await chromium.launch();
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    baseURL,
  });
  const page = await context.newPage();

  page.setDefaultTimeout(AUTH_TIMEOUT);

  try {
    await disableCookiePrompt(page);
    await page.goto(baseURL || '/', {
      waitUntil: 'load',
      timeout: NAVIGATION_TIMEOUT,
    });

    const userMenu = page.getByRole('button', { name: /User Avatar/ });
    const username = page.getByLabel('Red Hat login').filter({ visible: true });
    const lockdown = page
      .getByText('Lockdown', { exact: false })
      .filter({ visible: true });

    await userMenu
      .or(username)
      .or(lockdown)
      .first()
      .waitFor({ state: 'visible', timeout: AUTH_TIMEOUT });

    if (!(await userMenu.isVisible())) {
      await sharedLogin(page, user, password);
    }

    await userMenu.waitFor({ state: 'visible', timeout: AUTH_TIMEOUT });
    const storageStatePath = storageState as string;
    await mkdir(dirname(storageStatePath), { recursive: true });
    await context.storageState({ path: storageStatePath });
  } catch (error) {
    const lastUrl = new URL(page.url());
    const safeLastUrl =
      lastUrl.protocol === 'http:' || lastUrl.protocol === 'https:'
        ? `${lastUrl.origin}${lastUrl.pathname}`
        : lastUrl.protocol;
    console.error('Global setup last URL:', safeLastUrl);
    console.error('Global setup failed:', error);
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

export default globalSetup;
