import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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

  // Verifies the simplified 2-step flow (no Vertex YouTube tab or JA toggle) with AI-decided/explicit card count and collapsible custom topic input.
  it('renders only the 2-step AI Prompt + JSON flow and supports topic tag locking & card count selection', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ImportDrawer open={true} onClose={vi.fn()} onImport={vi.fn()} />);

    // No Vertex AI YouTube tab or JA language switcher
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /JA/ })).not.toBeInTheDocument();

    // Default should be "AI 決定" (not hardcoded to 20 cards)
    const autoBtn = screen.getByRole('button', { name: 'AI 決定' });
    expect(autoBtn).toHaveAttribute('aria-pressed', 'true');

    // Select a preset topic tag and copy prompt
    fireEvent.click(screen.getByRole('button', { name: 'Product Strategy' }));
    fireEvent.click(screen.getByRole('button', { name: /複製 Prompt/ }));
    await waitFor(() => {
      const copied = writeText.mock.calls.at(-1)?.[0] as string;
      expect(copied).toContain('由你依內容密度');
      expect(copied).not.toContain('萃取出 20 張');
      expect(copied).toContain('"topic": "Product Strategy"');
      expect(copied).toContain('完全統一');
      expect(copied).toContain('"endTimestamp"');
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
