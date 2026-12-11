import type { Meta, StoryObj } from '@storybook/react-webpack5';
import { expect, fn, userEvent, within } from 'storybook/test';
import { ServiceAccountsTable } from './ServiceAccountsTable';
import { ServiceAccount } from '../../types';

// Mock data for stories
const mockServiceAccounts: ServiceAccount[] = [
  {
    id: 'sa-001',
    clientId: 'client-abc-123',
    createdAt: 1704067200, // 2024-01-01
    createdBy: 'john.doe',
    name: 'my-api-service',
    description: 'Production API connector for backend services',
  },
  {
    id: 'sa-002',
    clientId: 'client-def-456',
    createdAt: 1706745600, // 2024-02-01
    createdBy: 'jane.smith',
    name: 'data-pipeline',
    description: 'ETL pipeline service account',
  },
  {
    id: 'sa-003',
    clientId: 'client-ghi-789',
    createdAt: 1709251200, // 2024-03-01
    createdBy: 'bob.wilson',
    name: 'monitoring-agent',
    description: 'System monitoring and alerting service',
  },
  {
    id: 'sa-004',
    clientId: 'client-jkl-012',
    createdAt: 1711929600, // 2024-04-01
    createdBy: 'alice.johnson',
    name: 'ci-cd-runner',
    description: 'Continuous integration runner account',
  },
  {
    id: 'sa-005',
    clientId: 'client-mno-345',
    createdAt: 1714521600, // 2024-05-01
    createdBy: 'john.doe',
    name: 'backup-service',
    description: 'Automated backup service account',
  },
  {
    id: 'sat-006',
    clientId: 'client-sat-006',
    type: 'service_access_token',
    expiresAt: 1798761600,
    serviceAccessTokenId: '|service-account-client-sat-006',
    createdAt: 1714521600,
    createdBy: 'john.doe',
    name: 'build-token',
    description: 'Build access',
  },
];

const meta: Meta<typeof ServiceAccountsTable> = {
  title: 'Pages/ListServiceAccountsPage/ServiceAccountsTable',
  component: ServiceAccountsTable,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: `
The ServiceAccountsTable component displays a list of service accounts using PatternFly DataView.

## Features
- **DataView Structure**: Uses DataView → DataViewToolbar → DataViewTable → DataViewToolbar pattern
- **URL-synced Pagination**: Pagination state is automatically synced with URL parameters
- **Loading State**: Shows skeleton rows while data is being fetched
- **Empty State**: Clear messaging when no data is available
- **Row Actions**: Reset credentials and Delete actions based on user permissions
        `,
      },
    },
  },
  argTypes: {
    serviceAccounts: {
      description: 'Array of service account objects to display',
    },
    itemCount: {
      description: 'Total count of items for pagination (optional)',
      control: { type: 'number' },
    },
    hasMore: {
      description: 'Whether there are more pages available',
      control: 'boolean',
    },
    isLoading: {
      description: 'Whether data is currently loading',
      control: 'boolean',
    },
  },
};

export default meta;
type Story = StoryObj<typeof ServiceAccountsTable>;

/**
 * Default state showing a list of service accounts with DataView pagination.
 * Pagination is automatically synced with URL parameters via useDataViewPagination hook.
 */
export const Default: Story = {
  tags: ['rhc-54014'],
  globals: { satFlag: 'enabled' },
  args: {
    serviceAccounts: mockServiceAccounts,
    hasMore: false,
    isLoading: false,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(
      canvas.getByRole('columnheader', { name: 'Client ID / Username' })
    ).toBeInTheDocument();
    expect(
      canvas.getByRole('columnheader', { name: 'Expiration' })
    ).toBeInTheDocument();
    const tokenRow = canvas.getByText('build-token').closest('tr');
    expect(tokenRow?.querySelectorAll('td')[5]).toHaveTextContent(
      '01 Jan 2027 00:00 UTC'
    );
    const regularRow = canvas.getByText('my-api-service').closest('tr');
    expect(regularRow?.querySelectorAll('td')[5]).toHaveTextContent('—');
    expect(canvas.getByText('client-abc-123')).toBeInTheDocument();
    expect(
      canvas.getByText('|service-account-client-sat-006')
    ).toBeInTheDocument();
    expect(canvas.queryByText('client-sat-006')).not.toBeInTheDocument();
    const tokenLabel = canvas.getByText('Token');
    expect(tokenLabel).toBeInTheDocument();
    expect(tokenLabel.closest('.pf-v6-c-label')).toHaveClass('pf-m-blue');
  },
};

export const SatFlagDisabled: Story = {
  globals: { satFlag: 'disabled' },
  args: {
    serviceAccounts: mockServiceAccounts,
    hasMore: false,
    isLoading: false,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(
      canvas.getByRole('columnheader', { name: 'Client ID' })
    ).toBeInTheDocument();
    expect(
      canvas.queryByRole('columnheader', { name: 'Client ID / Username' })
    ).not.toBeInTheDocument();
    expect(canvas.queryByText('Token')).not.toBeInTheDocument();
    expect(canvas.queryByText('client-sat-006')).not.toBeInTheDocument();
  },
};

export const CreateNewChoices: Story = {
  globals: { satFlag: 'enabled' },
  args: {
    serviceAccounts: mockServiceAccounts,
    hasMore: false,
    isLoading: false,
    onCreateToken: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Create new' }));
    const page = within(document.body);
    expect(page.getByText('Service account')).toBeInTheDocument();
    await userEvent.click(page.getByText('Service access token'));
    expect(args.onCreateToken).toHaveBeenCalledTimes(1);
  },
};

export const CreateNewFlagDisabled: Story = {
  globals: { satFlag: 'disabled' },
  args: {
    serviceAccounts: mockServiceAccounts,
    hasMore: false,
    isLoading: false,
    onCreateToken: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(
      canvas.getByRole('link', { name: 'Create service account' })
    ).toBeInTheDocument();
    expect(
      canvas.queryByRole('button', { name: 'Create new' })
    ).not.toBeInTheDocument();
  },
};

/**
 * Loading state showing skeleton placeholders while data is being fetched.
 * Uses SkeletonTableHead and SkeletonTableBody from @patternfly/react-component-groups.
 */
export const Loading: Story = {
  args: {
    serviceAccounts: [],
    hasMore: false,
    isLoading: true,
  },
};

/**
 * Empty state when no service accounts exist.
 * Displays a centered empty state with guidance.
 */
export const Empty: Story = {
  args: {
    serviceAccounts: [],
    hasMore: false,
    isLoading: false,
  },
};

/**
 * State with more pages available (hasMore = true).
 * Pagination shows "X of many" instead of total count.
 */
export const WithMorePages: Story = {
  args: {
    serviceAccounts: mockServiceAccounts,
    hasMore: true,
    isLoading: false,
  },
};

/**
 * State with explicit item count for accurate pagination.
 */
export const WithItemCount: Story = {
  args: {
    serviceAccounts: mockServiceAccounts,
    itemCount: 150,
    hasMore: true,
    isLoading: false,
  },
};
