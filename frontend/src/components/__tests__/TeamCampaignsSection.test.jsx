import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TeamCampaignsSection from '../TeamCampaignsSection';
import { apiClient } from '../../services/api';

jest.mock('../../services/api', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
  }),
}));

describe('TeamCampaignsSection candidates retry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders retryable error when candidate load fails and succeeds on retry', async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes('/team')) {
        return Promise.resolve({
          data: {
            totals: { raised_amount: 0, target_amount: 100, member_count: 1, progress_percent: 0 },
            members: [
              { id: 'parent-1', title: 'Parent', role: 'owner', raised_amount: 0, target_amount: 100, progress_percent: 0, asset_type: 'SOL' }
            ]
          }
        });
      }
      if (url.includes('/campaigns/mine')) {
        return Promise.reject(new Error('Network error'));
      }
      return Promise.reject(new Error('Unknown'));
    });

    render(<TeamCampaignsSection campaignId="parent-1" canManage={true} />);

    await waitFor(() => {
      expect(screen.getByTestId('team-candidates-error')).toBeInTheDocument();
    });

    // Now mock success for retry
    apiClient.get.mockImplementation((url) => {
      if (url.includes('/team')) {
        return Promise.resolve({
          data: {
            totals: { raised_amount: 0, target_amount: 100, member_count: 1, progress_percent: 0 },
            members: [
              { id: 'parent-1', title: 'Parent', role: 'owner', raised_amount: 0, target_amount: 100, progress_percent: 0, asset_type: 'SOL' }
            ]
          }
        });
      }
      if (url.includes('/campaigns/mine')) {
        return Promise.resolve({
          data: { campaigns: [{ id: 'child-1', title: 'My Other Campaign' }] }
        });
      }
      return Promise.reject(new Error('Unknown'));
    });

    fireEvent.click(screen.getByTestId('team-candidates-retry'));

    await waitFor(() => {
      expect(screen.queryByTestId('team-candidates-error')).not.toBeInTheDocument();
      expect(screen.getByText('My Other Campaign')).toBeInTheDocument();
    });
  });
});
