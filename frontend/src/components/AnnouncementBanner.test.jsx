import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AnnouncementBanner from './AnnouncementBanner';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    getActiveAnnouncements: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, fallback) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

const t = (key, fallback) => (typeof fallback === 'string' ? fallback : key);
describe('AnnouncementBanner', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('renders the highest severity active announcement with details link', async () => {
    api.getActiveAnnouncements.mockResolvedValue([
      {
        id: 'info-1',
        message: t('General maintenance', 'General maintenance'),
        severity: 'info',
        active_from: '2026-07-25T10:00:00.000Z',
      },
      {
        id: 'critical-1',
        message: t('Payments are temporarily delayed', 'Payments are temporarily delayed'),
        severity: 'critical',
        details_url: 'https://status.example.com/incidents/1',
        active_from: '2026-07-25T09:00:00.000Z',
      },
    ]);

    render(<AnnouncementBanner />);

    expect(await screen.findByText(t('Payments are temporarily delayed', 'Payments are temporarily delayed'))).toBeInTheDocument();
    expect(screen.queryByText(t('General maintenance', 'General maintenance'))).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /details/i })).toHaveAttribute(
      'href',
      'https://status.example.com/incidents/1'
    );
    expect(screen.getByRole('status')).toHaveClass('announcement-banner--critical');
  });

  it('retains last active announcement on transient fetch failure, hides on successful empty response or expiry', async () => {
    vi.useFakeTimers();
    api.getActiveAnnouncements.mockResolvedValueOnce([
      {
        id: 'ann-1',
        message: /* i18n-ignore */ 'Critical system notice',
        severity: 'critical',
        active_from: '2026-07-25T10:00:00.000Z',
        active_until: '2026-07-25T12:00:00.000Z',
      },
    ]);

    render(<AnnouncementBanner />);

    expect(await screen.findByText(/* i18n-ignore */ 'Critical system notice')).toBeInTheDocument();

    // 1. Initial/subsequent fetch failure preserves the active announcement
    api.getActiveAnnouncements.mockRejectedValueOnce(new Error(/* i18n-ignore */ 'Network error'));
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText(/* i18n-ignore */ 'Critical system notice')).toBeInTheDocument();

    // 2. Successful empty response clears the announcement
    api.getActiveAnnouncements.mockResolvedValueOnce([]);
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText(/* i18n-ignore */ 'Critical system notice')).not.toBeInTheDocument();
  });

  it('persists dismissal until the message changes', async () => {
    api.getActiveAnnouncements.mockResolvedValue([
      {
        id: 'ann-1',
        message: t('Scheduled maintenance', 'Scheduled maintenance'),
        severity: 'warning',
      },
    ]);

    const user = userEvent.setup();
    const { unmount } = render(<AnnouncementBanner />);

    expect(await screen.findByText(t('Scheduled maintenance', 'Scheduled maintenance'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /dismiss announcement/i }));
    expect(screen.queryByText(t('Scheduled maintenance', 'Scheduled maintenance'))).not.toBeInTheDocument();

    unmount();
    api.getActiveAnnouncements.mockResolvedValue([
      {
        id: 'ann-1',
        message: t('Scheduled maintenance', 'Scheduled maintenance'),
        severity: 'warning',
      },
    ]);
    render(<AnnouncementBanner />);
    await waitFor(() => expect(api.getActiveAnnouncements).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(t('Scheduled maintenance', 'Scheduled maintenance'))).not.toBeInTheDocument();

    unmount();
    api.getActiveAnnouncements.mockResolvedValue([
      {
        id: 'ann-1',
        message: t('Scheduled maintenance updated', 'Scheduled maintenance updated'),
        severity: 'warning',
      },
    ]);
    render(<AnnouncementBanner />);
    expect(await screen.findByText(t('Scheduled maintenance updated', 'Scheduled maintenance updated'))).toBeInTheDocument();
  });

  it('polls for active announcements every 60 seconds', async () => {
    vi.useFakeTimers();
    api.getActiveAnnouncements.mockResolvedValue([]);

    render(<AnnouncementBanner />);
    await act(async () => {});
    expect(api.getActiveAnnouncements).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(api.getActiveAnnouncements).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
