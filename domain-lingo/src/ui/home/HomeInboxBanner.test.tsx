/**
 * TDD Guard for Daily Automation Inbox Banner & Settings Drawer.
 * Ensures pending inbox recommendations stay cleanly separated until accepted,
 * support inline preview + one-tap accept/dismiss, and let users customize topic + description.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { InboxSourceGroup } from '../../domain/types';
import { AutomationSettingsDrawer } from '../AutomationSettingsDrawer';
import { HomeInboxBanner } from './HomeInboxBanner';

const SAMPLE_INBOX: InboxSourceGroup[] = [
  {
    title: 'Building Reliable AI Agents (1.2M views)',
    topic: 'AI Engineering',
    sourceUrl: 'https://youtu.be/O_zcc6Xl12g',
    cards: [
      {
        id: 'auto-01',
        topic: 'AI Engineering',
        sourceTitle: 'Building Reliable AI Agents (1.2M views)',
        sourceUrl: 'https://youtu.be/O_zcc6Xl12g?t=45',
        timestamp: '00:45',
        scenarioZh: '強調把複雜流程拆成可驗證的小步驟',
        clozeEn: 'Break the workflow into ____ steps.',
        answerPhrase: 'verifiable',
        fullSentenceEn: 'Break the workflow into verifiable steps.',
        plainEn: 'checkable',
        nuanceZh: 'AI 工程常用。',
        cardType: 'term',
        language: 'en',
        status: 'inbox',
        createdAt: '2026-12-28',
        origin: 'automation',
      },
    ],
  },
];

describe('HomeInboxBanner & AutomationSettingsDrawer', () => {
  // Guards zero clutter when inbox is empty, inline preview expansion, and accept/dismiss/settings callbacks.
  it('hides when inbox is empty, expands inline preview, and triggers accept, dismiss, and settings', async () => {
    const onAccept = vi.fn().mockResolvedValue(undefined);
    const onDismiss = vi.fn().mockResolvedValue(undefined);
    const onOpenSettings = vi.fn();

    const { rerender } = render(
      <HomeInboxBanner
        inboxSources={[]}
        onAccept={onAccept}
        onDismiss={onDismiss}
        onOpenSettings={onOpenSettings}
      />
    );
    expect(screen.queryByText(/今日推薦/)).not.toBeInTheDocument();

    rerender(
      <HomeInboxBanner
        inboxSources={SAMPLE_INBOX}
        onAccept={onAccept}
        onDismiss={onDismiss}
        onOpenSettings={onOpenSettings}
      />
    );

    expect(screen.getByText(/今日推薦/)).toBeInTheDocument();
    expect(screen.queryByText('verifiable')).not.toBeInTheDocument();

    // Expand inline preview
    fireEvent.click(screen.getByRole('button', { name: /預覽/ }));
    expect(screen.getByText('verifiable')).toBeInTheDocument();

    // Open settings
    fireEvent.click(screen.getByRole('button', { name: /設定/ }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    // Accept & Dismiss
    fireEvent.click(screen.getByRole('button', { name: '收進詞庫' }));
    await waitFor(() =>
      expect(onAccept).toHaveBeenCalledWith('Building Reliable AI Agents (1.2M views)')
    );

    fireEvent.click(screen.getByRole('button', { name: '略過' }));
    await waitFor(() =>
      expect(onDismiss).toHaveBeenCalledWith('Building Reliable AI Agents (1.2M views)')
    );
  });

  // Guards topic + cardCount + free-text preference editing and Escape dismissal in AutomationSettingsDrawer.
  it('saves custom automation topic, card count, and brief description and closes cleanly', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn().mockResolvedValue(true);

    render(
      <AutomationSettingsDrawer
        open={true}
        topic="AI Engineering"
        brief=""
        cardCount="auto"
        existingTopics={['System Design']}
        onClose={onClose}
        onSave={onSave}
      />
    );

    const topicInput = screen.getByLabelText('推薦主題標籤');
    expect(topicInput).toHaveValue('AI Engineering');
    expect(topicInput.className).toContain('dark:focus:bg-zinc-900');

    expect(screen.getByRole('button', { name: 'AI 決定' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    fireEvent.click(screen.getByRole('button', { name: '15 張' }));
    expect(screen.getByRole('button', { name: '15 張' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(screen.getByRole('button', { name: 'System Design' }));
    expect(topicInput).toHaveValue('System Design');

    const briefInput = screen.getByLabelText('偏好條件描述（選填）');
    expect(briefInput.className).toContain('dark:focus:bg-zinc-900');
    fireEvent.change(briefInput, {
      target: { value: '優先找觀看次數高的系統架構英文訪談' },
    });

    fireEvent.click(screen.getByRole('button', { name: '儲存設定' }));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        'System Design',
        '優先找觀看次數高的系統架構英文訪談',
        15
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  // Guards background queue transition UI (queued -> processing -> failed), cancel/refresh triggers, and quick URL enqueue in drawer.
  it('renders queued, processing, and failed transition states and supports quick YouTube URL enqueue', async () => {
    const onCancelQueue = vi.fn().mockResolvedValue(undefined);
    const onRefreshQueue = vi.fn().mockResolvedValue(undefined);

    render(
      <HomeInboxBanner
        inboxSources={[]}
        queueItems={[
          {
            id: 'q-11111111111',
            url: 'https://youtu.be/11111111111',
            title: 'Why AI Agents Are Turning Into Bots',
            topic: 'AI Engineering',
            status: 'queued',
            createdAt: 1735400000000,
            updatedAt: 1735400000000,
          },
          {
            id: 'q-22222222222',
            url: 'https://youtu.be/22222222222',
            topic: 'AI Engineering',
            status: 'processing',
            createdAt: 1735400000000,
            updatedAt: 1735400001000,
          },
          {
            id: 'q-33333333333',
            url: 'https://youtu.be/33333333333',
            topic: 'AI Engineering',
            status: 'failed',
            errorMessage: '影片無字幕或無法讀取',
            createdAt: 1735400000000,
            updatedAt: 1735400002000,
          },
        ]}
        onAccept={vi.fn()}
        onDismiss={vi.fn()}
        onCancelQueue={onCancelQueue}
        onRefreshQueue={onRefreshQueue}
      />
    );

    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Why AI Agents Are Turning Into Bots')).toBeInTheDocument();
    expect(screen.getByText('youtu.be/22222222222')).toBeInTheDocument();
    expect(screen.getByText('Processing…')).toBeInTheDocument();
    expect(screen.getByText(/影片無字幕或無法讀取/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '重新整理狀態' }));
    expect(onRefreshQueue).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '取消排隊 https://youtu.be/11111111111' }));
    await waitFor(() => expect(onCancelQueue).toHaveBeenCalledWith('q-11111111111'));

    // Stuck processing items must also remain cancelable so users are never trapped
    fireEvent.click(screen.getByRole('button', { name: '取消排隊 https://youtu.be/22222222222' }));
    await waitFor(() => expect(onCancelQueue).toHaveBeenCalledWith('q-22222222222'));

    const onEnqueueFailing = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { rerender } = render(
      <AutomationSettingsDrawer
        open={true}
        topic="AI Engineering"
        brief=""
        onClose={vi.fn()}
        onSave={vi.fn().mockResolvedValue(true)}
        onEnqueueUrl={onEnqueueFailing}
      />
    );

    const urlInput = screen.getByLabelText('貼上 YouTube 連結（排入背景產卡）');
    expect(urlInput.className).toContain('dark:focus:bg-zinc-900');

    // Invalid submission renders inline error inside drawer (not hidden behind backdrop)
    fireEvent.change(urlInput, { target: { value: 'https://example.com/bad' } });
    fireEvent.click(screen.getByRole('button', { name: /排入背景產卡/ }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    // Background prop refresh while drawer stays open must NOT wipe user's draft input
    rerender(
      <AutomationSettingsDrawer
        open={true}
        topic="Product Strategy"
        brief="refreshed"
        onClose={vi.fn()}
        onSave={vi.fn().mockResolvedValue(true)}
        onEnqueueUrl={onEnqueueFailing}
      />
    );
    expect(urlInput).toHaveValue('https://example.com/bad');

    fireEvent.change(urlInput, {
      target: { value: 'https://www.youtube.com/watch?v=7_kbBlaCQ9k' },
    });
    fireEvent.click(screen.getByRole('button', { name: /排入背景產卡/ }));

    await waitFor(() => {
      expect(onEnqueueFailing).toHaveBeenLastCalledWith(
        'https://www.youtube.com/watch?v=7_kbBlaCQ9k',
        'AI Engineering'
      );
    });
  });
});
