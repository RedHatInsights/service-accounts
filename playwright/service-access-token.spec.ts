import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SERVICE_ACCOUNTS_URL, ensureLoggedIn } from './test-utils';

process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

type CleanupState = {
  name?: string;
  apiUrl?: string;
  authorization?: string;
  type?: 'service_account' | 'service_access_token';
  deleted: boolean;
};

async function requestCredential(
  url: string,
  authorization: string,
  method: 'GET' | 'POST' | 'DELETE',
  body?: { name: string; description: string }
) {
  try {
    return await fetch(url, {
      method,
      headers: {
        Authorization: authorization,
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error(`Credential ${method} transport failed`);
  }
}

const test = base.extend<{ credentialCleanup: CleanupState }>({
  credentialCleanup: [
    // Playwright requires object destructuring for fixture dependencies.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const state: CleanupState = { deleted: false };
      await use(state);

      const { apiUrl, authorization, deleted, name, type } = state;
      if (deleted || !apiUrl || !authorization || !name || !type) return;

      const lookup = async () => {
        const response = await requestCredential(
          `${apiUrl}?name=${encodeURIComponent(name)}&first=0&max=2`,
          authorization,
          'GET'
        );
        if (!response.ok)
          throw new Error(
            `Credential cleanup lookup failed (${response.status})`
          );
        const matches: { id: string; name: string; type?: string }[] =
          await response.json();
        if (
          !Array.isArray(matches) ||
          matches.length > 1 ||
          matches.some(
            (item) =>
              item.name !== name ||
              (type === 'service_access_token'
                ? item.type !== type
                : item.type !== undefined && item.type !== 'service_account')
          )
        ) {
          throw new Error(
            'Credential cleanup lookup did not uniquely identify the fixture'
          );
        }
        return matches;
      };
      await expect
        .poll(async () => (await lookup()).length, { timeout: 10000 })
        .toBe(1);
      const [fixture] = await lookup();
      const result = await requestCredential(
        `${apiUrl}/${fixture.id}`,
        authorization,
        'DELETE'
      );
      if (!result.ok)
        throw new Error(`Credential cleanup delete failed (${result.status})`);
      await expect
        .poll(async () => (await lookup()).length, { timeout: 10000 })
        .toBe(0);
    },
    { timeout: 30000 },
  ],
});

// Credential dialogs and SSO responses must never enter CI artifacts.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function openServiceAccountsPage(page: Page, search = '') {
  const listResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).pathname.endsWith('/apis/service_accounts/v1')
  );
  await page.goto(`${SERVICE_ACCOUNTS_URL}${search}`);
  await expect(
    page.locator('[data-ouia-component-id="service-accounts-page-title"]')
  ).toBeVisible({ timeout: 30000 });
  const response = await listResponse;
  expect(
    response.ok(),
    `Service account list failed (${response.status()})`
  ).toBe(true);
}

async function skipIfSatDisabled(page: Page) {
  const createNew = page.getByRole('button', { name: 'Create new' });
  const createToken = page.getByRole('button', {
    name: 'Create service access token',
  });
  const createAccount = page.getByRole('link', {
    name: 'Create service account',
  });
  await expect(createNew.or(createToken).or(createAccount).first()).toBeVisible(
    { timeout: 30000 }
  );
  test.skip(
    !(await createNew.isVisible()) && !(await createToken.isVisible()),
    'SAT flag disabled for the Konflux test account'
  );
}

test.describe('Service access token - authenticated journey', () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env.E2E_USER || !process.env.E2E_PASSWORD) {
      test.skip(true, 'E2E_USER and E2E_PASSWORD required');
    }
    await ensureLoggedIn(page);
  });

  test('creates, filters, resets, and deletes only its own token', async ({
    page,
    credentialCleanup,
  }) => {
    const name = `sat-e2e-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    const description = 'Playwright SAT lifecycle fixture';
    const table = page.getByRole('table', {
      name: 'List of created service accounts',
    });
    const row = table.getByRole('row').filter({ hasText: name });
    credentialCleanup.name = name;
    credentialCleanup.type = 'service_access_token';

    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        request.url().includes('/apis/service_accounts/v1') &&
        !request.url().includes('/resetSecret')
      ) {
        credentialCleanup.apiUrl = request.url().split('?')[0];
        credentialCleanup.authorization = request.headers().authorization;
      }
    });

    await openServiceAccountsPage(page);
    await skipIfSatDisabled(page);
    const createNew = page.getByRole('button', { name: 'Create new' });
    if (await createNew.isVisible()) {
      await createNew.click();
      await page.getByText('Service access token', { exact: true }).click();
    } else {
      await page
        .getByRole('button', { name: 'Create service access token' })
        .click();
    }

    const create = page.getByRole('dialog', {
      name: 'Create a service access token',
    });
    await create
      .getByRole('textbox', { name: /^Service access token name/i })
      .fill(name);
    await create.getByLabel('Short description').fill(description);
    await create.getByRole('button', { name: 'Create' }).click();

    const credentials = page.getByRole('dialog', {
      name: 'Service access token credentials',
    });
    await expect(credentials).toBeVisible();
    const username = await credentials
      .getByRole('textbox', { name: 'Username' })
      .inputValue();
    const token = await credentials
      .getByRole('textbox', { name: 'Token' })
      .inputValue();
    expect(username).toMatch(/^\|service-account-/);
    expect(token.length).toBeGreaterThan(0);
    await expect(
      credentials.getByRole('button', { name: 'Close' })
    ).toBeDisabled();
    await credentials
      .getByRole('checkbox', {
        name: 'I have copied the username and token',
      })
      .check();
    await credentials.getByRole('button', { name: 'Close' }).click();
    await expect(credentials).toBeHidden();

    const filters = `?name=${encodeURIComponent(
      name
    )}&type=service_access_token`;
    await openServiceAccountsPage(page, filters);
    await expect(row).toBeVisible();
    await expect(row).toContainText('Token');
    await expect(row).toContainText(description);
    await expect(row).toContainText(
      username.replace(/^\|service-account-/, '')
    );
    await expect(row).not.toContainText(username);
    await expect(row.getByRole('cell').nth(3)).not.toBeEmpty();
    await expect(row.getByRole('cell').nth(4)).not.toBeEmpty();

    const openAction = async (action: string) => {
      await row.getByRole('button', { name: 'Kebab toggle' }).click();
      await page.getByRole('menuitem', { name: action }).click();
    };

    await openAction('Reset credentials');
    const reset = page.getByRole('dialog', {
      name: 'Reset service access token credentials?',
    });
    await expect(page).toHaveURL(/type=service_access_token/);
    await expect(reset).toContainText('username will stay the same');
    await reset.getByRole('link', { name: 'Cancel' }).click();
    await expect(reset).toBeHidden();
    await expect(page).toHaveURL(/type=service_access_token/);
    await openAction('Reset credentials');
    await reset.getByRole('button', { name: 'Reset' }).click();
    const replacement = page.getByRole('dialog', {
      name: 'Service access token credentials',
    });
    await expect(replacement).toBeVisible();
    await expect(
      replacement.getByRole('textbox', { name: 'Username' })
    ).toHaveValue(username);
    expect(
      (await replacement.getByRole('textbox', { name: 'Token' }).inputValue())
        .length
    ).toBeGreaterThan(0);
    await replacement
      .getByRole('checkbox', {
        name: 'I have copied the username and token',
      })
      .check();
    await replacement.getByRole('button', { name: 'Close' }).click();
    await expect(page).toHaveURL(/type=service_access_token/);
    await openServiceAccountsPage(page, filters);
    await expect(row).toBeVisible();

    await openAction('Delete service access token');
    const remove = page.getByRole('dialog', {
      name: 'Delete service access token?',
    });
    await expect(remove).toContainText(name);
    await remove.getByRole('button', { name: 'Cancel' }).click();
    await expect(row).toBeVisible();
    await expect(page).toHaveURL(/type=service_access_token/);
    await openAction('Delete service access token');
    await remove.getByRole('button', { name: 'Delete' }).click();
    await expect(
      page.getByText(`Service access token "${name}" has been deleted.`)
    ).toBeVisible();
    await expect(row).toHaveCount(0);
    await expect(page).toHaveURL(/type=service_access_token/);
    credentialCleanup.deleted = true;
  });

  test('keeps ordinary service accounts visible in the type-filtered list', async ({
    page,
    credentialCleanup,
  }) => {
    page.on('request', (request) => {
      if (
        request.method() === 'GET' &&
        new URL(request.url()).pathname.endsWith('/apis/service_accounts/v1')
      ) {
        credentialCleanup.apiUrl = request.url().split('?')[0];
        credentialCleanup.authorization = request.headers().authorization;
      }
    });
    await openServiceAccountsPage(page);
    await skipIfSatDisabled(page);
    const { apiUrl, authorization } = credentialCleanup;
    if (!apiUrl || !authorization)
      throw new Error('List request did not provide API access');

    const name = `sa-e2e-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    const response = await requestCredential(apiUrl, authorization, 'POST', {
      name,
      description: 'Playwright ordinary service account fixture',
    });
    if (!response.ok)
      throw new Error(
        `Service account fixture create failed (${response.status})`
      );
    credentialCleanup.name = name;
    credentialCleanup.type = 'service_account';

    await openServiceAccountsPage(
      page,
      `?name=${encodeURIComponent(name)}&type=service_account`
    );
    const table = page.getByRole('table', {
      name: 'List of created service accounts',
    });
    const row = table.getByRole('row').filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(row.getByRole('cell').nth(2)).not.toBeEmpty();
    await expect(
      row.locator('.pf-v6-c-label').getByText('Token', { exact: true })
    ).toHaveCount(0);
    await expect(page).toHaveURL(/type=service_account/);
  });
});
