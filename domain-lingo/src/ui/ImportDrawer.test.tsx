import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../services/apiClient';
import { ImportDrawer } from './ImportDrawer';

describe('ImportDrawer', () => {
  it('stays open to show warnings when import succeeds with duplicate ID warnings (C3)', async () => {
    const onClose = vi.fn();
    const onImport = vi.fn().mockResolvedValue({
      count: 1,
      warnings: ['偵測到重複卡片 ID「demo-01」，已採用較後面的版本。'],
    });

    render(<ImportDrawer open={true} onClose={onClose} onImport={onImport} />);

    fireEvent.click(screen.getByRole('button', { name: '填入範例格式' }));
    fireEvent.click(screen.getByRole('button', { name: '確認匯入' }));

    await waitFor(() => {
      expect(screen.getByText(/已成功匯入 1 張卡片/)).toBeInTheDocument();
      expect(screen.getByText(/偵測到重複卡片 ID/)).toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '完成關閉' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes automatically on clean import and supports Escape key dismissal', async () => {
    const onClose = vi.fn();
    const onImport = vi.fn().mockResolvedValue({ count: 2, warnings: [] });

    render(<ImportDrawer open={true} onClose={onClose} onImport={onImport} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '填入範例格式' }));
    fireEvent.click(screen.getByRole('button', { name: '確認匯入' }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });

  it('supports YouTube URL ingestion, reveals transcript fallback on TRANSCRIPT_UNAVAILABLE, and blocks when monthly quota is exhausted', async () => {
    const err = new ApiError(422, 'TRANSCRIPT_UNAVAILABLE', '此影片無法自動擷取字幕');
    const onIngestYouTube = vi.fn().mockRejectedValueOnce(err);

    const { rerender } = render(
      <ImportDrawer
        open={true}
        quota={{
          weeklyUsed: 1,
          weeklyLimit: 35,
          monthlyVideos: 5,
          monthlyMaxVideos: 50,
          monthlyUsd: 0.05,
          monthlyMaxUsd: 2.0,
          monthlyBlocked: false,
        }}
        onClose={vi.fn()}
        onImport={vi.fn()}
        onIngestYouTube={onIngestYouTube}
      />
    );

    const urlInput = screen.getByPlaceholderText(/youtube\.com\/watch/i);
    fireEvent.change(urlInput, {
      target: { value: 'https://youtu.be/oUxt3qG3QvE' },
    });
    fireEvent.click(screen.getByRole('button', { name: '生成字卡' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/顯示逐字稿/)).toBeInTheDocument();
    });

    // Monthly hard-stop disables generation button
    rerender(
      <ImportDrawer
        open={true}
        quota={{
          weeklyUsed: 1,
          weeklyLimit: 35,
          monthlyVideos: 50,
          monthlyMaxVideos: 50,
          monthlyUsd: 2.0,
          monthlyMaxUsd: 2.0,
          monthlyBlocked: true,
        }}
        onClose={vi.fn()}
        onImport={vi.fn()}
        onIngestYouTube={onIngestYouTube}
      />
    );
    expect(screen.getByRole('button', { name: '生成字卡' })).toBeDisabled();
  });

  it('defaults allowDirectVideo to false, exposes cost/length warning tooltip, and copies formatted AI prompt in JSON tab', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const onIngestYouTube = vi.fn().mockResolvedValue({
      topic: 'AI',
      sourceTitle: 'Demo',
      count: 1,
      cards: [],
      quota: {
        weeklyUsed: 1,
        weeklyLimit: 35,
        monthlyVideos: 1,
        monthlyMaxVideos: 50,
        monthlyUsd: 0.01,
        monthlyMaxUsd: 2.0,
        monthlyBlocked: false,
      },
    });

    render(
      <ImportDrawer
        open={true}
        onClose={vi.fn()}
        onImport={vi.fn()}
        onIngestYouTube={onIngestYouTube}
      />
    );

    // Toggle cost/length warning tooltip
    fireEvent.click(screen.getByRole('button', { name: '查看影片長度與月額度警示' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent(/60 分鐘長片/);

    // Opt-in checkbox defaults to unchecked, can be enabled explicitly
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();

    fireEvent.change(screen.getByPlaceholderText(/youtube\.com\/watch/i), {
      target: { value: 'https://youtu.be/6hxp0SpGxz8' },
    });
    fireEvent.click(screen.getByRole('button', { name: '生成字卡' }));
    await waitFor(() => {
      expect(onIngestYouTube).toHaveBeenCalledWith(
        expect.objectContaining({ allowDirectVideo: true })
      );
    });

    // Switch to JSON tab, select JA + preset topic tag, and verify 1-click prompt locks that exact tag
    fireEvent.click(screen.getByRole('tab', { name: /貼上 JSON/ }));
    fireEvent.click(screen.getByRole('button', { name: /JA/ }));
    fireEvent.click(screen.getByRole('button', { name: '商務日文' }));
    fireEvent.click(screen.getByRole('button', { name: /複製 Prompt/ }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"language": "ja"'));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"topic": "商務日文"'));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('完全統一'));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('可點擊複製的小卡片'));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('"endTimestamp"'));
    });
  });

  // Verifies external AI Prompt supports letting AI decide card count by default or picking an explicit count.
  it('lets users choose AI-decided or explicit card count in the external AI prompt helper', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ImportDrawer open={true} onClose={vi.fn()} onImport={vi.fn()} />);

    // Default should be "AI 決定" (not hardcoded to 20 cards)
    const autoBtn = screen.getByRole('button', { name: 'AI 決定' });
    expect(autoBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /複製 Prompt/ }));
    await waitFor(() => {
      const copied = writeText.mock.calls.at(-1)?.[0] as string;
      expect(copied).toContain('由你依內容密度');
      expect(copied).not.toContain('萃取出 20 張');
    });

    // Custom topic input is collapsed by default behind "+ 自訂" (Less is More)
    expect(screen.queryByLabelText('自訂統一主題標籤')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ 自訂' }));
    expect(screen.getByLabelText('自訂統一主題標籤')).toBeInTheDocument();

    // Selecting an explicit count updates the generated prompt
    fireEvent.click(screen.getByRole('button', { name: '10 張' }));
    fireEvent.click(screen.getByRole('button', { name: /複製 Prompt|已複製/ }));
    await waitFor(() => {
      const copied = writeText.mock.calls.at(-1)?.[0] as string;
      expect(copied).toContain('萃取出 10 張');
    });
  });
});
