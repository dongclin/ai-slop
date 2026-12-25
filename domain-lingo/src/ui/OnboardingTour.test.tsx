/**
 * TDD Guard for the Single-Screen Minimal Quick Guide (`OnboardingTour`).
 * Ensures dynamic AI_LAUNCHERS & real MasteryXpBar reuse (anti-drift),
 * clean Escape/CTA dismissal, and direct 新增教材 shortcut for empty decks.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingTour } from './OnboardingTour';
import { AI_LAUNCHERS } from './promptTemplate';

describe('OnboardingTour', () => {
  // Verifies all 3 flows appear on a single scannable sheet reusing real AI_LAUNCHERS + MasteryXpBar.
  it('renders single-screen 3-row guide reusing live AI_LAUNCHERS and MasteryXpBar', () => {
    const onClose = vi.fn();

    render(<OnboardingTour open={true} hasCards={true} onClose={onClose} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    for (const launcher of AI_LAUNCHERS) {
      expect(screen.getByText(new RegExp(launcher.label))).toBeInTheDocument();
    }
    expect(screen.getByText('EXP')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /新增教材/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '開始使用' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Verifies empty-deck users get a unified 新增教材 shortcut and Escape closes cleanly.
  it('offers 新增教材 shortcut for empty decks and dismisses on Escape', () => {
    const onClose = vi.fn();
    const onOpenImport = vi.fn();

    render(
      <OnboardingTour
        open={true}
        hasCards={false}
        onClose={onClose}
        onOpenImport={onOpenImport}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /新增教材/ }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onOpenImport).toHaveBeenCalledTimes(1);
  });
});
