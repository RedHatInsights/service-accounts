import type { Meta, StoryObj } from '@storybook/react-webpack5';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import React, { useState } from 'react';
import { ServiceAccessTokenUnavailableError } from '../../shared/createServiceAccessToken';
import {
  CreateServiceAccessTokenFlow,
  CreatedServiceAccessToken,
} from './CreateServiceAccessTokenFlow';

const exampleCredentials: CreatedServiceAccessToken = {
  username: '|service-account-client-demo',
  token: 'demo-token-shown-once',
};

const StoryFlow = ({
  shouldFail = false,
  unsupportedBackend = false,
  onCreate,
}: {
  shouldFail?: boolean;
  unsupportedBackend?: boolean;
  onCreate?: (
    name: string,
    description: string,
    expirationDays: 30 | 60 | 90
  ) => void;
}) => {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Open token creation</button>
      {isOpen && (
        <CreateServiceAccessTokenFlow
          createToken={async (name, description, expirationDays) => {
            onCreate?.(name, description, expirationDays);
            if (unsupportedBackend)
              throw new ServiceAccessTokenUnavailableError();
            if (shouldFail)
              throw new Error('Failed to create service access token (403)');
            return exampleCredentials;
          }}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
};

const meta: Meta<typeof StoryFlow> = {
  title: 'User Journeys/Service Access Tokens/Create',
  component: StoryFlow,
  args: { onCreate: fn() },
  tags: ['autodocs', 'rhc-54014'],
  parameters: {
    docs: {
      description: {
        component:
          'The create callback is mocked here to exercise the one-time credential display.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof StoryFlow>;

export const CreateAndCopyOnce: Story = {
  play: async ({ args }) => {
    const page = within(document.body);
    const create = page.getByRole('button', { name: 'Create' });
    expect(create).toBeDisabled();

    // Scope notice alert is visible and non-dismissible
    expect(
      page.getByText(
        'Service access tokens work only with content on packages.redhat.com'
      )
    ).toBeInTheDocument();
    expect(
      page.getByText(/cannot be used with console\.redhat\.com APIs/)
    ).toBeInTheDocument();
    expect(
      page.getByRole('link', { name: 'create a service account' })
    ).toBeInTheDocument();
    expect(page.getByRole('link', { name: 'Learn more' })).toBeInTheDocument();

    const expiration = page.getByLabelText(/Expiration/);
    expect(expiration).toHaveValue('');
    expect(page.getByRole('option', { name: '30 days' })).toBeInTheDocument();
    expect(page.getByRole('option', { name: '60 days' })).toBeInTheDocument();
    expect(page.getByRole('option', { name: '90 days' })).toBeInTheDocument();

    await userEvent.click(
      page.getByRole('button', {
        name: 'Help for the service access token name field',
      })
    );
    expect(
      await page.findByText(
        'Please provide a simple and short name for the service access token you are creating'
      )
    ).toBeInTheDocument();
    await userEvent.type(
      page.getByRole('textbox', { name: /^Service access token name/ }),
      'automation-token'
    );
    await userEvent.type(
      page.getByLabelText(/Short description/),
      'Build access'
    );
    expect(create).toBeDisabled();
    await userEvent.selectOptions(expiration, '30');
    await userEvent.click(create);
    expect(args.onCreate).toHaveBeenCalledWith(
      'automation-token',
      'Build access',
      30
    );

    await waitFor(() =>
      expect(
        page.getByText('Credentials successfully generated')
      ).toBeInTheDocument()
    );
    expect(
      page.getByDisplayValue('|service-account-client-demo')
    ).toBeInTheDocument();
    expect(page.getByDisplayValue('demo-token-shown-once')).toBeInTheDocument();

    // Scope reminder shown in credentials view
    expect(
      page.getByText(
        'This token works only with content on packages.redhat.com.'
      )
    ).toBeInTheDocument();

    const close = page.getByRole('button', { name: 'Close' });
    expect(close).toBeDisabled();
    await userEvent.click(
      page.getByLabelText('I have copied the username and token')
    );
    await userEvent.click(close);

    expect(
      page.queryByDisplayValue('demo-token-shown-once')
    ).not.toBeInTheDocument();
    await userEvent.click(
      page.getByRole('button', { name: 'Open token creation' })
    );
    expect(
      page.queryByDisplayValue('demo-token-shown-once')
    ).not.toBeInTheDocument();
  },
};

export const FailedCreation: Story = {
  args: { shouldFail: true },
  play: async ({ args }) => {
    const page = within(document.body);
    await userEvent.type(
      page.getByRole('textbox', { name: /^Service access token name/ }),
      'automation-token'
    );
    await userEvent.type(
      page.getByLabelText(/Short description/),
      'Build access'
    );
    await userEvent.selectOptions(page.getByLabelText(/Expiration/), '60');
    await userEvent.click(page.getByRole('button', { name: 'Create' }));
    expect(args.onCreate).toHaveBeenCalledWith(
      'automation-token',
      'Build access',
      60
    );
    await waitFor(() =>
      expect(
        page.getByText(
          'The service access token could not be created. Try again.'
        )
      ).toBeInTheDocument()
    );
    expect(
      page.queryByText('Credentials successfully generated')
    ).not.toBeInTheDocument();
  },
};

export const UnsupportedBackend: Story = {
  args: { unsupportedBackend: true },
  play: async ({ args }) => {
    const page = within(document.body);
    await userEvent.type(
      page.getByRole('textbox', { name: /^Service access token name/ }),
      'automation-token'
    );
    await userEvent.type(
      page.getByLabelText(/Short description/),
      'Build access'
    );
    await userEvent.selectOptions(page.getByLabelText(/Expiration/), '90');
    await userEvent.click(page.getByRole('button', { name: 'Create' }));
    expect(args.onCreate).toHaveBeenCalledWith(
      'automation-token',
      'Build access',
      90
    );
    await waitFor(() =>
      expect(
        page.getByText(/not available in this environment yet/)
      ).toBeInTheDocument()
    );
    expect(
      page.queryByText('Credentials successfully generated')
    ).not.toBeInTheDocument();
  },
};
