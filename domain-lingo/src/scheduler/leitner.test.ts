import { describe, expect, it } from 'vitest';
import type { Card, ReviewRecord } from '../domain/types';
import { SessionLeitnerScheduler } from './leitner';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 1_700_000_000_000;

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id,
    topic: 'AI Engineering',
    sourceTitle: 'Syntax #1064',
    sourceUrl: 'https://youtu.be/oUxt3qG3QvE',
    timestamp: '01:00',
    scenarioZh: '測試情境',
    clozeEn: 'Test ____ here.',
    answerPhrase: 'phrase',
    fullSentenceEn: 'Test phrase here.',
    plainEn: 'plain version',
    nuanceZh: '語氣說明',
    cardType: 'term',
    status: 'active',
    createdAt: '2026-12-22',
    origin: 'seed',
    ...overrides,
  };
}

describe('SessionLeitnerScheduler', () => {
  const scheduler = new SessionLeitnerScheduler();

  it('filters archived cards, topic, and sourceTitle, ordering overdue before new cards', () => {
    const cards = [
      makeCard('archived-1', { status: 'archived' }),
      makeCard('other-topic', { topic: 'Product' }),
      makeCard('new-card'),
      makeCard('overdue-card'),
      makeCard('future-card'),
    ];
    const reviews = new Map<string, ReviewRecord>([
      [
        'overdue-card',
        {
          cardId: 'overdue-card',
          ownerId: 'u1',
          box: 1,
          streak: 1,
          lapses: 0,
          nextReviewAt: NOW - DAY_MS,
          lastReviewedAt: NOW - 2 * DAY_MS,
        },
      ],
      [
        'future-card',
        {
          cardId: 'future-card',
          ownerId: 'u1',
          box: 2,
          streak: 2,
          lapses: 0,
          nextReviewAt: NOW + 3 * DAY_MS,
          lastReviewedAt: NOW - DAY_MS,
        },
      ],
    ]);

    const dueQueue = scheduler.buildSessionQueue(cards, reviews, NOW, {
      topic: 'AI Engineering',
      dueOnly: true,
    });
    expect(dueQueue.map((c) => c.id)).toEqual(['overdue-card', 'new-card']);

    const fullQueue = scheduler.buildSessionQueue(cards, reviews, NOW, {
      topic: 'AI Engineering',
      dueOnly: false,
    });
    expect(fullQueue.map((c) => c.id)).toEqual([
      'overdue-card',
      'new-card',
      'future-card',
    ]);
  });

  // Guards FSRS dynamic intervals (>30d up to 365d), legacy review hydration, and implicit hint difficulty (Hard vs Good vs Easy).
  it('computes FSRS dynamic intervals beyond 30d (capped at 365d) and differentiates hint-assisted Hard vs unassisted Good/Easy', () => {
    // 1. Spaced progression grows smoothly past the old 30d Leitner cap up to 365d
    let t = NOW;
    let rec = scheduler.recordReview('c1', 'u1', 'got_it', undefined, t, 'recall');
    expect(rec.fsrsStability).toBeGreaterThan(0);
    expect(rec.fsrsDifficulty).toBeGreaterThanOrEqual(1);
    expect(rec.fsrsDifficulty).toBeLessThanOrEqual(10);
    expect(rec.streak).toBe(1);
    expect(rec.nextReviewAt).toBeGreaterThan(t);

    for (let i = 0; i < 6; i++) {
      t = rec.nextReviewAt;
      const fmt = (rec.masteryWeight ?? 0) >= 75 ? 'free_recall' : 'recall';
      rec = scheduler.recordReview('c1', 'u1', 'got_it', rec, t, fmt);
    }
    const finalIntervalDays = Math.round((rec.nextReviewAt - t) / DAY_MS);
    expect(finalIntervalDays).toBeGreaterThan(30);
    expect(finalIntervalDays).toBeLessThanOrEqual(365);

    // 2. Implicit hint difficulty: assisted got_it (Hard) gets shorter interval, higher difficulty, and smaller mastery gain than unassisted (Good/Easy)
    const baseReview: ReviewRecord = {
      cardId: 'c2',
      ownerId: 'u1',
      box: 3,
      streak: 3,
      lapses: 0,
      masteryWeight: 70,
      recentOutcomes: ['got_it', 'got_it'],
      nextReviewAt: NOW,
      lastReviewedAt: NOW - 7 * DAY_MS,
    };
    const assisted = scheduler.recordReview('c2', 'u1', 'got_it', baseReview, NOW, 'recall', {
      usedHint: true,
    });
    const unassisted = scheduler.recordReview('c2', 'u1', 'got_it', baseReview, NOW, 'recall', {
      usedHint: false,
    });
    const freeEasy = scheduler.recordReview('c2', 'u1', 'got_it', baseReview, NOW, 'free_recall', {
      usedHint: false,
    });

    expect(assisted.nextReviewAt).toBeLessThan(unassisted.nextReviewAt);
    expect(assisted.fsrsDifficulty!).toBeGreaterThan(unassisted.fsrsDifficulty!);
    expect(assisted.masteryWeight!).toBeLessThan(unassisted.masteryWeight!);
    expect(freeEasy.nextReviewAt).toBeGreaterThan(unassisted.nextReviewAt);
  });

  it('applies smooth weight decay (not harsh zeroing) and tracks recentOutcomes on again', () => {
    const prev: ReviewRecord = {
      cardId: 'c1',
      ownerId: 'u1',
      box: 4,
      streak: 4,
      lapses: 0,
      masteryWeight: 80,
      recentOutcomes: ['got_it', 'got_it', 'got_it'],
      nextReviewAt: NOW - 1000,
      lastReviewedAt: NOW - 7 * DAY_MS,
    };
    const next = scheduler.recordReview('c1', 'u1', 'again', prev, NOW, 'recall');
    // Smooth decay: 80 * 0.6 - 10 = 38 (drops to mid-tier quiz, not zero!)
    expect(next.masteryWeight).toBe(38);
    expect(next.box).toBe(1);
    expect(next.streak).toBe(0);
    expect(next.lapses).toBe(1);
    expect(next.recentOutcomes).toEqual(['got_it', 'got_it', 'got_it', 'again']);
    expect(next.nextReviewAt).toBe(NOW);

    // A low-weight card slipping again drops to 0
    const next2 = scheduler.recordReview('c1', 'u1', 'again', next, NOW, 'quiz');
    expect(next2.masteryWeight).toBe(13);
    expect(next2.box).toBe(0);
    expect(next2.recentOutcomes).toEqual([
      'got_it',
      'got_it',
      'got_it',
      'again',
      'again',
    ]);
  });

  it('caps passive learn-stage weight gain at 35 and graduates through quiz (60) to recall (100)', () => {
    const afterLearn = scheduler.recordReview('c1', 'u1', 'got_it', undefined, NOW, 'learn');
    expect(afterLearn.masteryWeight).toBe(35);
    expect(afterLearn.recentOutcomes).toEqual(['got_it']);

    // Repeated learn-stage got_it still caps at 35 (prevents illusion of competence)
    const afterSecondLearn = scheduler.recordReview('c1', 'u1', 'got_it', afterLearn, NOW, 'learn');
    expect(afterSecondLearn.masteryWeight).toBe(35);

    // Passing quiz advances to 60 (ready for independent recall)
    const afterQuiz = scheduler.recordReview('c1', 'u1', 'got_it', afterLearn, NOW, 'quiz');
    expect(afterQuiz.masteryWeight).toBe(60);

    // Passing recall pushes toward 100
    const afterRecall = scheduler.recordReview('c1', 'u1', 'got_it', afterQuiz, NOW, 'recall');
    expect(afterRecall.masteryWeight).toBeGreaterThan(75);
  });

  it('re-queues missed card at offset when enough cards remain and clamps cleanly without duplicates on short queues', () => {
    const c1 = makeCard('c1');
    const c2 = makeCard('c2');
    const c3 = makeCard('c3');
    const c4 = makeCard('c4');
    const c5 = makeCard('c5');

    const longResult = scheduler.requeueMissedCard([c2, c3, c4, c5], c1, 3);
    expect(longResult.map((c) => c.id)).toEqual(['c2', 'c3', 'c4', 'c1', 'c5']);

    const shortResult = scheduler.requeueMissedCard([c2], c1, 3);
    expect(shortResult.map((c) => c.id)).toEqual(['c2', 'c1']);

    const emptyResult = scheduler.requeueMissedCard([], c1, 3);
    expect(emptyResult.map((c) => c.id)).toEqual(['c1']);

    const dedupResult = scheduler.requeueMissedCard([c1, c2], c1, 3);
    expect(dedupResult.map((c) => c.id)).toEqual(['c2', 'c1']);
  });

  it('caps session queue length and mixes weak (50%), growth (30%), and consolidation (20%) cards', () => {
    const cards = Array.from({ length: 15 }, (_, i) => makeCard(`c${i + 1}`));
    const reviews = new Map<string, ReviewRecord>();
    // c1..c6: weak/struggling (weight 15)
    for (let i = 1; i <= 6; i++) {
      reviews.set(`c${i}`, {
        cardId: `c${i}`,
        ownerId: 'u1',
        box: 0,
        streak: 0,
        lapses: 2,
        masteryWeight: 15,
        recentOutcomes: ['again', 'again'],
        nextReviewAt: NOW - DAY_MS,
        lastReviewedAt: NOW - 2 * DAY_MS,
      });
    }
    // c7..c11: growth (weight 45)
    for (let i = 7; i <= 11; i++) {
      reviews.set(`c${i}`, {
        cardId: `c${i}`,
        ownerId: 'u1',
        box: 2,
        streak: 1,
        lapses: 0,
        masteryWeight: 45,
        recentOutcomes: ['got_it'],
        nextReviewAt: NOW - DAY_MS,
        lastReviewedAt: NOW - 2 * DAY_MS,
      });
    }
    // c12..c15: consolidation (weight 85, overdue)
    for (let i = 12; i <= 15; i++) {
      reviews.set(`c${i}`, {
        cardId: `c${i}`,
        ownerId: 'u1',
        box: 4,
        streak: 4,
        lapses: 0,
        masteryWeight: 85,
        recentOutcomes: ['got_it', 'got_it'],
        nextReviewAt: NOW - DAY_MS,
        lastReviewedAt: NOW - 15 * DAY_MS,
      });
    }

    const mixed = scheduler.buildSessionQueue(cards, reviews, NOW, {
      limit: 10,
    });
    expect(mixed).toHaveLength(10);

    const weakCount = mixed.filter((c) => Number(c.id.slice(1)) <= 6).length;
    const growthCount = mixed.filter(
      (c) => Number(c.id.slice(1)) >= 7 && Number(c.id.slice(1)) <= 11
    ).length;
    const solidCount = mixed.filter((c) => Number(c.id.slice(1)) >= 12).length;

    expect(weakCount).toBe(5);
    expect(growthCount).toBe(3);
    expect(solidCount).toBe(2);
  });

  it('never downgrades masteryWeight or box when an already-mastered card passes in quiz or learn format (C1)', () => {
    const mastered: ReviewRecord = {
      cardId: 'c1',
      ownerId: 'u1',
      box: 5,
      streak: 6,
      lapses: 0,
      masteryWeight: 92,
      recentOutcomes: ['got_it', 'got_it', 'got_it'],
      nextReviewAt: NOW - 1000,
      lastReviewedAt: NOW - 30 * DAY_MS,
    };

    const afterQuiz = scheduler.recordReview('c1', 'u1', 'got_it', mastered, NOW, 'quiz');
    expect(afterQuiz.masteryWeight).toBe(92);
    expect(afterQuiz.box).toBe(5);
    expect(afterQuiz.nextReviewAt).toBeGreaterThanOrEqual(NOW + 30 * DAY_MS);

    const afterLearn = scheduler.recordReview('c1', 'u1', 'got_it', mastered, NOW, 'learn');
    expect(afterLearn.masteryWeight).toBe(92);
    expect(afterLearn.box).toBe(5);
    expect(afterLearn.nextReviewAt).toBeGreaterThanOrEqual(NOW + 30 * DAY_MS);
  });

  it('interleaves upcoming cards across weight tiers when dueOnly is false (I5)', () => {
    const cards = [
      makeCard('w1'),
      makeCard('w2'),
      makeCard('w3'),
      makeCard('g1'),
      makeCard('s1'),
    ];
    const reviews = new Map<string, ReviewRecord>([
      [
        'w1',
        { cardId: 'w1', ownerId: 'u1', box: 0, streak: 0, lapses: 1, masteryWeight: 15, recentOutcomes: ['again'], nextReviewAt: NOW + DAY_MS, lastReviewedAt: NOW },
      ],
      [
        'w2',
        { cardId: 'w2', ownerId: 'u1', box: 0, streak: 0, lapses: 1, masteryWeight: 20, recentOutcomes: ['again'], nextReviewAt: NOW + DAY_MS, lastReviewedAt: NOW },
      ],
      [
        'w3',
        { cardId: 'w3', ownerId: 'u1', box: 0, streak: 0, lapses: 1, masteryWeight: 25, recentOutcomes: ['again'], nextReviewAt: NOW + DAY_MS, lastReviewedAt: NOW },
      ],
      [
        'g1',
        { cardId: 'g1', ownerId: 'u1', box: 2, streak: 1, lapses: 0, masteryWeight: 50, recentOutcomes: ['got_it'], nextReviewAt: NOW + 3 * DAY_MS, lastReviewedAt: NOW },
      ],
      [
        's1',
        { cardId: 's1', ownerId: 'u1', box: 4, streak: 4, lapses: 0, masteryWeight: 90, recentOutcomes: ['got_it', 'got_it'], nextReviewAt: NOW + 14 * DAY_MS, lastReviewedAt: NOW },
      ],
    ]);

    const queue = scheduler.buildSessionQueue(cards, reviews, NOW, { dueOnly: false });
    // Pattern places growth card at index 2 (not after all 3 weak cards)
    expect(queue.map((c) => c.id)).toEqual(['w1', 'w2', 'g1', 'w3', 's1']);
  });
});
