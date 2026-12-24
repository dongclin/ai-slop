import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewRecord } from '../domain/types';
import { TEST_CARDS as SEED_CARDS } from '../test/fixtures';
import { VocabBookView } from './VocabBookView';

describe('VocabBookView', () => {
  it('filters by starred bookmarks, missed cards, and search query, and triggers star toggle & study starred', () => {
    const onToggleBookmark = vi.fn();
    const onSpeak = vi.fn();
    const onStudyStarred = vi.fn();
    const reviews = new Map<string, ReviewRecord>([
      [
        SEED_CARDS[1].id,
        {
          cardId: SEED_CARDS[1].id,
          ownerId: 'u1',
          box: 0,
          streak: 0,
          lapses: 2,
          nextReviewAt: Date.now(),
          lastReviewedAt: Date.now(),
        },
      ],
    ]);

    render(
      <VocabBookView
        cards={SEED_CARDS.slice(0, 4)}
        reviews={reviews}
        bookmarkedIds={new Set([SEED_CARDS[0].id])}
        speechSupported={true}
        onBack={vi.fn()}
        onToggleBookmark={onToggleBookmark}
        onSpeak={onSpeak}
        onStudyStarred={onStudyStarred}
      />
    );

    const phrase0 = SEED_CARDS[0].answerPhrase;
    const phrase1 = SEED_CARDS[1].answerPhrase;
    const phrase2 = SEED_CARDS[2].answerPhrase;

    expect(screen.getByText(phrase0)).toBeInTheDocument();
    expect(screen.getByText(phrase1)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /已收藏/ }));
    expect(screen.getByText(phrase0)).toBeInTheDocument();
    expect(screen.queryByText(phrase1)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /只刷收藏單字/ }));
    expect(onStudyStarred).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /常錯詞彙/ }));
    expect(screen.getByText(phrase1)).toBeInTheDocument();
    expect(screen.queryByText(phrase0)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /全部/ }));
    fireEvent.change(screen.getByPlaceholderText(/搜尋單字/), {
      target: { value: phrase2 },
    });
    expect(screen.getByText(phrase2)).toBeInTheDocument();
    expect(screen.queryByText(phrase0)).not.toBeInTheDocument();
  });
});
