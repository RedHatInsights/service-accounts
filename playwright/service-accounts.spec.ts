/* eslint-disable no-unused-vars -- Playwright types are used only in type annotations */
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { SERVICE_ACCOUNTS_URL, disableCookiePrompt } from './test-utils';

test.use({ ignoreHTTPSErrors: true });

const EMPTY_STATE_TITLE = 'No service accounts or service access tokens yet';
const EMPTY_STATE_TITLE_WITHOUT_SAT = 'No service accounts yet';
const CREDENTIALS_CHECKBOX = 'I have copied the client ID and secret';
const SERVICE_ACCOUNTS_TITLE = 'Service Accounts';

function uniqueServiceAccountName(): string {
  return `test-sa-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function serviceAccountRow(page: Page, name: string): Locator {
  return page.getByRole('row', {
    name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
  });
}

async function waitForServiceAccountsList(page: Page): Promise<void> {
  const firstRow = page
    .locator('[data-ouia-component-id^="service-accounts-table-tr-"]')
    .first();
  const emptyState = page.getByRole('heading', {
    name: /^No service accounts(?: or service access tokens)? yet$/,
  });
  await expect(firstRow.or(emptyState)).toBeVisible({ timeout: 30_000 });
}

async function findServiceAccountRow(
  page: Page,
  name: string
): Promise<Locator | undefined> {
  await waitForServiceAccountsList(page);
  const row = serviceAccountRow(page, name);
  if (await row.isVisible()) return row;

  const nextPage = page
    .getByRole('button', { name: 'Go to next page' })
    .filter({ visible: true })
    .first();
  if (!(await nextPage.count())) return undefined;

  while (await nextPage.isEnabled()) {
    const range = page
      .getByRole('button', { name: /\d+ - \d+ of (?:\d+|many)/i })
      .filter({ visible: true })
      .first();
    const previousRange = await range.innerText();
    await nextPage.click();
    await expect(range).not.toHaveText(previousRange);
    await waitForServiceAccountsList(page);
    if (await row.isVisible()) return row;
  }

  return undefined;
}

async function requireServiceAccountRow(
  page: Page,
  name: string
): Promise<Locator> {
  const row = await findServiceAccountRow(page, name);
  if (!row) throw new Error(`Service account not found in the list: ${name}`);
  return row;
}

async function openServiceAccountsPage(page: Page): Promise<void> {
  await page.goto(SERVICE_ACCOUNTS_URL);
  await expect(
    page.getByRole('heading', { name: SERVICE_ACCOUNTS_TITLE, level: 1 })
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    page
      .getByRole('button', { name: 'Create new' })
      .or(page.getByRole('link', { name: 'Create service account' }))
      .first()
  ).toBeVisible({ timeout: 30_000 });
  await waitForServiceAccountsList(page);
}

async function openCreateDialog(page: Page): Promise<Locator> {
  const createNew = page.getByRole('button', { name: 'Create new' });
  const createServiceAccount = page.getByRole('link', {
    name: 'Create service account',
  });

  await expect(createNew.or(createServiceAccount).first()).toBeVisible();
  if (await createNew.isVisible()) {
    await createNew.click();
    await page.getByText('Service account', { exact: true }).click();
  } else {
    await createServiceAccount.click();
  }

  const dialog = page.getByRole('dialog', { name: /Create a service account/ });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function fillCreateForm(
  dialog: Locator,
  name: string,
  description: string
): Promise<void> {
  const fields = dialog.getByRole('textbox');
  await fields.nth(0).fill(name);
  await fields.nth(1).fill(description);
}

async function readCredential(
  dialog: Locator,
  label: 'Client ID' | 'Client secret'
): Promise<string> {
  const field = dialog.getByRole('textbox', { name: label });
  await expect(field).toBeVisible();
  await expect(field).toHaveAttribute('readonly', '');
  return field.inputValue();
}

async function acknowledgeCredentials(dialog: Locator): Promise<void> {
  const close = dialog.locator('[data-ouia-component-id="button-close"]');
  await expect(close).toBeDisabled();
  await dialog.getByRole('checkbox', { name: CREDENTIALS_CHECKBOX }).check();
  await expect(close).toBeEnabled();
  await close.click();
}

async function createServiceAccount(
  page: Page,
  name: string
): Promise<{ clientId: string; secret: string }> {
  const form = await openCreateDialog(page);
  await fillCreateForm(form, name, 'Created by the service accounts E2E test');
  await form.getByRole('button', { name: 'Create' }).click();

  const credentials = page.getByRole('dialog', {
    name: 'Service account credentials',
  });
  await expect(
    credentials.getByRole('heading', {
      name: 'Credentials successfully generated',
    })
  ).toBeVisible();

  const result = {
    clientId: await readCredential(credentials, 'Client ID'),
    secret: await readCredential(credentials, 'Client secret'),
  };
  await acknowledgeCredentials(credentials);
  await requireServiceAccountRow(page, name);
  return result;
}

async function openRowAction(
  page: Page,
  name: string,
  action: 'Reset credentials' | 'Delete service account'
): Promise<void> {
  const row = await requireServiceAccountRow(page, name);
  await row.getByRole('button').last().click();
  await page.getByRole('menuitem', { name: action }).click();
}

async function removeServiceAccount(page: Page, name: string): Promise<void> {
  await openServiceAccountsPage(page);
  const row = await findServiceAccountRow(page, name);
  if (!row) return;
  await openRowAction(page, name, 'Delete service account');
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Delete service account?' })
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
}

test.describe('Service Accounts UI test plan', () => {
  let createdAccountName: string | undefined;

  test.beforeEach(async ({ page }) => {
    createdAccountName = undefined;
    if (!process.env.E2E_USER || !process.env.E2E_PASSWORD) {
      test.skip(
        true,
        'E2E_USER and E2E_PASSWORD required for authenticated tests'
      );
    }
    await disableCookiePrompt(page);
  });

  test.afterEach(async ({ page }) => {
    if (createdAccountName) {
      await removeServiceAccount(page, createdAccountName);
    }
  });

  test('TC-01: loads the page and shows the empty state', async ({ page }) => {
    await page.route(
      '**/realms/redhat-external/apis/service_accounts/v1?*',
      (route) => route.fulfill({ json: [] })
    );

    await openServiceAccountsPage(page);
    await expect(
      page.getByRole('heading', { name: SERVICE_ACCOUNTS_TITLE, level: 1 })
    ).toBeVisible();
    await expect(
      page.getByText(/Use service accounts to securely and automatically/)
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Watch a video to learn more' })
    ).toBeVisible();

    const breadcrumb = page.getByRole('navigation', { name: /Breadcrumb/i });
    await expect(breadcrumb).toContainText('Red Hat Hybrid Cloud Console');
    await expect(breadcrumb).toContainText('Identity & Access Management');
    await expect(breadcrumb).toContainText('Service Accounts');

    const emptyStateTitle = page.getByRole('heading', {
      name: EMPTY_STATE_TITLE,
      level: 2,
    });
    const emptyStateTitleWithoutSat = page.getByRole('heading', {
      name: EMPTY_STATE_TITLE_WITHOUT_SAT,
      level: 2,
    });
    const createTokenButton = page.getByRole('button', {
      name: 'Create service access token',
    });
    if (await createTokenButton.isVisible()) {
      await expect(emptyStateTitle).toBeVisible();
    } else {
      await expect(emptyStateTitleWithoutSat).toBeVisible();
      await expect(createTokenButton).toHaveCount(0);
    }
    await expect(
      page.getByRole('link', { name: 'Create service account' })
    ).toBeVisible();
  });

  test('TC-02: creates a service account and acknowledges its credentials', async ({
    page,
  }) => {
    await openServiceAccountsPage(page);
    const name = uniqueServiceAccountName();
    createdAccountName = name;
    const dialog = await openCreateDialog(page);

    const fields = dialog.getByRole('textbox');
    await expect(fields).toHaveCount(2);
    await expect(fields.nth(0)).toBeVisible();
    await expect(fields.nth(1)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled();

    await fillCreateForm(
      dialog,
      name,
      'Created by the service accounts E2E test'
    );
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Create' }).click();

    const credentials = page.getByRole('dialog', {
      name: 'Service account credentials',
    });
    await expect(
      credentials.getByRole('heading', {
        name: 'Credentials successfully generated',
        level: 2,
      })
    ).toBeVisible();
    await expect(credentials.getByRole('textbox')).toHaveCount(2);
    await expect(
      credentials.getByTestId('modalCredentials-copyClientID')
    ).toBeVisible();
    await expect(
      credentials.getByTestId('modalCredentials-copyClientSecret')
    ).toBeVisible();
    await expect(
      credentials.getByText(/client secret won’t appear again/i)
    ).toBeVisible();

    const clientId = await readCredential(credentials, 'Client ID');
    expect(clientId).toMatch(/^[0-9a-f-]{36}$/i);
    await acknowledgeCredentials(credentials);
    await requireServiceAccountRow(page, name);
  });

  test('TC-03: displays the account in the table with pagination and sorting', async ({
    page,
  }) => {
    await openServiceAccountsPage(page);
    const name = uniqueServiceAccountName();
    createdAccountName = name;
    const { clientId } = await createServiceAccount(page, name);

    const table = page.getByRole('grid');
    for (const column of [
      'Name',
      'Description',
      'Owner',
      'Time created',
      'Actions',
    ]) {
      await expect(
        table.getByRole('columnheader', { name: column, exact: true })
      ).toBeVisible();
    }
    await expect(
      table.getByRole('columnheader', { name: /Client ID( \/ Username)?/ })
    ).toBeVisible();

    const row = serviceAccountRow(page, name);
    const cells = row.getByRole('gridcell');
    const headers = table.getByRole('columnheader');
    await expect(cells.nth(0)).toHaveText(name);
    await expect(cells.nth(1)).toHaveText(
      'Created by the service accounts E2E test'
    );
    await expect(cells.nth(2)).toContainText(clientId);
    await expect(cells.nth(3)).not.toBeEmpty();
    await expect(cells.nth(4)).not.toBeEmpty();

    const expirationHeader = table.getByRole('columnheader', {
      name: 'Expiration',
      exact: true,
    });
    if (await expirationHeader.count()) {
      const expirationIndex = await expirationHeader.evaluate((header) =>
        Array.from(header.parentElement?.children ?? []).indexOf(header)
      );
      expect(expirationIndex).toBeGreaterThanOrEqual(0);
      await expect(cells.nth(expirationIndex)).toHaveText('—');
    }
    await expect(cells).toHaveCount(await headers.count());

    await expect(
      page.getByRole('navigation', { name: 'Pagination' }).first()
    ).toBeVisible();
    await expect(
      page
        .getByRole('button', { name: /\d+ - \d+ of (?:\d+|many)/i })
        .filter({ visible: true })
        .first()
    ).toBeVisible();
    const nameSortButton = table.getByRole('button', {
      name: 'Name',
      exact: true,
    });
    if (await nameSortButton.count()) {
      for (const sortable of ['Name', 'Description', 'Time created']) {
        await expect(
          table.getByRole('button', { name: sortable, exact: true })
        ).toBeVisible();
      }
    }
  });

  test('TC-04: filters service accounts by name, client ID, and owner', async ({
    page,
  }) => {
    await openServiceAccountsPage(page);
    const name = uniqueServiceAccountName();
    createdAccountName = name;
    const { clientId } = await createServiceAccount(page, name);

    if (!(await page.getByRole('button', { name: /Show Filters/i }).isVisible())) {
      await removeServiceAccount(page, name);
      createdAccountName = undefined;
      test.skip(true, 'Service account filtering is disabled by feature flag');
    }

    const nameFilter = page.getByPlaceholder('Filter by name');
    if (!(await nameFilter.isVisible())) {
      await page.getByRole('button', { name: /Show Filters/i }).click();
    }
    const toolbar = page.locator(
      '[data-ouia-component-id="service-accounts-table-header-toolbar"]'
    );
    const owner = await serviceAccountRow(page, name)
      .getByRole('gridcell')
      .nth(3)
      .innerText();
    const filterType = toolbar.getByRole('button', {
      name: 'Name',
      exact: true,
    });
    await filterType.click();
    await expect(
      page.getByRole('menuitem', { name: 'Name', exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: /Client ID( \/ Username)?/ })
    ).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Owner' })).toBeVisible();
    await page.getByRole('menuitem', { name: 'Name', exact: true }).click();

    const filter = page.getByPlaceholder('Filter by name');
    await filter.fill(name);
    await expect(serviceAccountRow(page, name)).toBeVisible();
    await filter.fill('no-such-service-account');
    await expect(
      page.getByText(
        'No results match the filter criteria. Clear all filters and try again.'
      )
    ).toBeVisible();
    await page.getByRole('button', { name: /Clear all filters/i }).click();
    await expect(serviceAccountRow(page, name)).toBeVisible();

    await toolbar.getByRole('button', { name: 'Name', exact: true }).click();
    await page
      .getByRole('menuitem', { name: /Client ID( \/ Username)?/ })
      .click();
    await page.getByPlaceholder(/Filter by client ID(?: \/ username)?/i).fill(clientId);
    await expect(serviceAccountRow(page, name)).toBeVisible();

    await toolbar
      .getByRole('button', { name: /Client ID( \/ Username)?/ })
      .click();
    await page.getByRole('menuitem', { name: 'Owner' }).click();
    await page.getByPlaceholder('Filter by owner').fill(owner);
    await expect(serviceAccountRow(page, name)).toBeVisible();
  });

  test('TC-05: resets the client secret while keeping the client ID', async ({
    page,
  }) => {
    await openServiceAccountsPage(page);
    const name = uniqueServiceAccountName();
    createdAccountName = name;
    const original = await createServiceAccount(page, name);

    await openRowAction(page, name, 'Reset credentials');
    const resetDialog = page.getByRole('dialog', {
      name: 'Reset service account credentials?',
    });
    await expect(resetDialog.getByText(name)).toBeVisible();
    await expect(
      resetDialog.getByText(/client secret.*will be reset/i)
    ).toBeVisible();
    await resetDialog.getByRole('button', { name: 'Reset' }).click();

    const credentials = page.getByRole('dialog', {
      name: 'Service account credentials',
    });
    await expect(
      credentials.getByRole('heading', {
        name: 'Credentials successfully generated',
        level: 2,
      })
    ).toBeVisible();
    const updated = {
      clientId: await readCredential(credentials, 'Client ID'),
      secret: await readCredential(credentials, 'Client secret'),
    };
    expect(updated.clientId).toBe(original.clientId);
    expect(updated.secret).not.toBe(original.secret);

    await acknowledgeCredentials(credentials);
    await requireServiceAccountRow(page, name);
  });

  test('TC-06: deletes a service account after warning confirmation', async ({
    page,
  }) => {
    await openServiceAccountsPage(page);
    const name = uniqueServiceAccountName();
    createdAccountName = name;
    await createServiceAccount(page, name);

    await openRowAction(page, name, 'Delete service account');
    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('heading', { name: 'Delete service account?' })
    ).toBeVisible();
    await expect(dialog.getByText(name)).toBeVisible();
    await expect(dialog.getByText(`${name} will be deleted.`)).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete' }).click();

    await expect(serviceAccountRow(page, name)).toHaveCount(0);
    await expect(
      page.getByText(`${name} service account deleted`)
    ).toBeVisible();
    createdAccountName = undefined;
  });

  test('TC-07: validates service account names before enabling create', async ({
    page,
  }) => {
    await openServiceAccountsPage(page);
    const dialog = await openCreateDialog(page);
    const nameField = dialog.getByRole('textbox').nth(0);
    const create = dialog.getByRole('button', { name: 'Create' });

    await nameField.fill('Test SA with spaces!');
    await expect(
      dialog.getByText(
        'Must start with a letter and end with a letter or number. Valid characters include lowercase letters from a to z, numbers from 0 to 9, and hyphens ( - ).'
      )
    ).toBeVisible();
    await expect(create).toBeDisabled();

    await nameField.fill(uniqueServiceAccountName());
    await expect(
      dialog.getByText(
        /Must start with a letter and end with a letter or number/
      )
    ).toHaveCount(0);
    await expect(create).toBeDisabled();
  });

  test('TC-08: cancel and close both dismiss the create flow without creating an account', async ({
    page,
  }) => {
    await openServiceAccountsPage(page);
    const name = uniqueServiceAccountName();
    let dialog = await openCreateDialog(page);
    await fillCreateForm(dialog, name, 'Partial description');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);

    dialog = await openCreateDialog(page);
    await fillCreateForm(dialog, name, 'Partial description');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(serviceAccountRow(page, name)).toHaveCount(0);
  });
});
