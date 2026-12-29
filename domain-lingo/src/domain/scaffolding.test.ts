import { describe, expect, it } from 'vitest';
import type { ReviewRecord } from './types';
import {
  computeMasteryTrend,
  deriveMasteryWeight,
  formatMasteryBadge,
  resolveCardStage,
  resolveDispatchFormat,
} from './scaffolding';

function makeReview(overrides: Partial<ReviewRecord> = {}): ReviewRecord {
  return {
    cardId: 'c1',
    ownerId: 'u1',
    box: 1,
    streak: 1,
    lapses: 0,
    nextReviewAt: 2000,
    lastReviewedAt: 1000,
    ...overrides,
  };
}

describe('Weight + Trend adaptive scaffolding & dispatch', () => {
  it('defaults to learn stage for unseen cards and box-0 cards in auto mode', () => {
    expect(resolveCardStage(undefined, 'auto')).toBe('learn');
    expect(
      resolveCardStage(makeReview({ box: 0, streak: 0, lapses: 1 }), 'auto')
    ).toBe('learn');
  });

  it('graduates to recall stage once card has reached box >= 1 in pure swipe fallback', () => {
    expect(resolveCardStage(makeReview({ box: 1 }), 'auto')).toBe('recall');
  });

  it('respects explicit manual override regardless of review box', () => {
    expect(resolveCardStage(undefined, 'recall')).toBe('recall');
    expect(resolveCardStage(makeReview({ box: 2, streak: 2 }), 'learn')).toBe(
      'learn'
    );
  });

  it('derives masteryWeight from explicit weight or smoothly from legacy box', () => {
    expect(deriveMasteryWeight(undefined)).toBe(0);
    expect(deriveMasteryWeight(makeReview({ masteryWeight: 64 }))).toBe(64);
    expect(deriveMasteryWeight(makeReview({ box: 0 }))).toBe(0);
    expect(deriveMasteryWeight(makeReview({ box: 1 }))).toBe(35);
    expect(deriveMasteryWeight(makeReview({ box: 3 }))).toBe(75);
  });

  it('classifies mastery trend as new, rising, steady, falling, or struggling', () => {
    expect(computeMasteryTrend(undefined)).toBe('new');
    expect(
      computeMasteryTrend(
        makeReview({ recentOutcomes: ['got_it', 'got_it'] })
      )
    ).toBe('rising');
    expect(
      computeMasteryTrend(makeReview({ recentOutcomes: ['got_it'] }))
    ).toBe('steady');
    expect(
      computeMasteryTrend(
        makeReview({ recentOutcomes: ['got_it', 'got_it', 'again'] })
      )
    ).toBe('falling');
    expect(
      computeMasteryTrend(
        makeReview({ recentOutcomes: ['again', 'got_it', 'again'] })
      )
    ).toBe('struggling');
  });

  it('dispatches learn (<30 or struggling), quiz (30..59 or high falling), and recall (>=60 steady/rising)', () => {
    // New / low weight -> learn
    expect(resolveDispatchFormat(undefined)).toBe('learn');
    expect(
      resolveDispatchFormat(
        makeReview({ masteryWeight: 20, recentOutcomes: ['again'] })
      )
    ).toBe('learn');

    // Mid weight -> quiz warm-up
    expect(
      resolveDispatchFormat(
        makeReview({ masteryWeight: 40, recentOutcomes: ['got_it'] })
      )
    ).toBe('quiz');

    // High weight but just slipped (falling) -> graceful step-down to quiz, NOT learn
    expect(
      resolveDispatchFormat(
        makeReview({
          masteryWeight: 68,
          recentOutcomes: ['got_it', 'got_it', 'again'],
        })
      )
    ).toBe('quiz');

    // Struggling card (repeated misses) -> drops back to learn to rebuild context
    expect(
      resolveDispatchFormat(
        makeReview({
          masteryWeight: 45,
          recentOutcomes: ['again', 'got_it', 'again'],
        })
      )
    ).toBe('learn');

    // Mid-high weight (60..74) steady/rising -> independent cloze recall
    expect(
      resolveDispatchFormat(
        makeReview({
          masteryWeight: 72,
          recentOutcomes: ['got_it', 'got_it'],
        })
      )
    ).toBe('recall');

    // High weight (>=75) steady/rising -> Stage 4 zero-cloze free_recall
    expect(
      resolveDispatchFormat(
        makeReview({
          masteryWeight: 75,
          recentOutcomes: ['got_it', 'got_it'],
        })
      )
    ).toBe('free_recall');

    // High weight (>=75) falling -> still steps down to quiz
    expect(
      resolveDispatchFormat(
        makeReview({
          masteryWeight: 82,
          recentOutcomes: ['got_it', 'again'],
        })
      )
    ).toBe('quiz');
  });

  it('formats minimalist mastery & trend pills cleanly', () => {
    expect(formatMasteryBadge(undefined).label).toBe('新卡');
    expect(
      formatMasteryBadge(
        makeReview({ masteryWeight: 45, recentOutcomes: ['got_it', 'got_it'] })
      ).label
    ).toBe('熟練 45% ↑');
    expect(
      formatMasteryBadge(
        makeReview({
          masteryWeight: 62,
          recentOutcomes: ['got_it', 'got_it', 'again'],
        })
      ).label
    ).toBe('熟練 62% ↓');
    expect(
      formatMasteryBadge(
        makeReview({
          masteryWeight: 18,
          recentOutcomes: ['again', 'got_it', 'again'],
        })
      ).label
    ).toBe('卡關 18% ↕');
  });

  it('recovers from struggling immediately after a successful got_it so cards advance to quiz', () => {
    const recovered = makeReview({
      masteryWeight: 35,
      recentOutcomes: ['again', 'again', 'got_it'],
    });
    expect(computeMasteryTrend(recovered)).toBe('steady');
    expect(resolveDispatchFormat(recovered)).toBe('quiz');
  });
});
