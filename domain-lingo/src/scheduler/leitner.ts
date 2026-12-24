import {
  computeMasteryTrend,
  deriveMasteryWeight,
} from '../domain/scaffolding';
import type {
  Card,
  DispatchFormat,
  ReviewRecord,
  SwipeOutcome,
} from '../domain/types';
import type { ReviewScheduler, SessionFilterOptions } from './interface';

const DAY_MS = 24 * 60 * 60 * 1000;
const LEITNER_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;
const MAX_RECENT_OUTCOMES = 5;

function interleaveBuckets(
  weak: Card[],
  growth: Card[],
  solid: Card[]
): Card[] {
  const result: Card[] = [];
  let wi = 0;
  let gi = 0;
  let si = 0;

  // Anti-frustration 6-slot cadence: 2 weak -> 1 growth -> 1 weak -> 1 solid -> 1 growth
  const pattern: Array<'w' | 'g' | 's'> = ['w', 'w', 'g', 'w', 's', 'g'];
  let step = 0;

  while (wi < weak.length || gi < growth.length || si < solid.length) {
    const slot = pattern[step % pattern.length];
    step += 1;
    if (slot === 'w' && wi < weak.length) {
      result.push(weak[wi++]);
    } else if (slot === 'g' && gi < growth.length) {
      result.push(growth[gi++]);
    } else if (slot === 's' && si < solid.length) {
      result.push(solid[si++]);
    } else {
      // Drain whichever bucket still has items
      if (wi < weak.length) result.push(weak[wi++]);
      else if (gi < growth.length) result.push(growth[gi++]);
      else if (si < solid.length) result.push(solid[si++]);
    }
  }
  return result;
}

export class SessionLeitnerScheduler implements ReviewScheduler {
  buildSessionQueue(
    cards: Card[],
    reviews: Map<string, ReviewRecord>,
    nowMs: number,
    options: SessionFilterOptions = {}
  ): Card[] {
    const { topic, sourceTitle, dueOnly = true, limit } = options;

    const filtered = cards.filter((card) => {
      if (card.status !== 'active') return false;
      if (topic && topic !== 'ALL' && card.topic !== topic) return false;
      if (sourceTitle && sourceTitle !== 'ALL' && card.sourceTitle !== sourceTitle) {
        return false;
      }
      return true;
    });

    const weakReviewed: Card[] = [];
    const weakFresh: Card[] = [];
    const growthDue: Card[] = [];
    const solidDue: Card[] = [];
    const upcomingWeak: Card[] = [];
    const upcomingGrowth: Card[] = [];
    const upcomingSolid: Card[] = [];

    for (const card of filtered) {
      const review = reviews.get(card.id);
      if (!review) {
        weakFresh.push(card);
        continue;
      }
      const weight = deriveMasteryWeight(review);
      const trend = computeMasteryTrend(review);
      if (review.nextReviewAt > nowMs) {
        if (!dueOnly) {
          if (weight < 30 || trend === 'struggling' || trend === 'falling') {
            upcomingWeak.push(card);
          } else if (weight < 75) {
            upcomingGrowth.push(card);
          } else {
            upcomingSolid.push(card);
          }
        }
        continue;
      }
      if (weight < 30 || trend === 'struggling' || trend === 'falling') {
        weakReviewed.push(card);
      } else if (weight < 75) {
        growthDue.push(card);
      } else {
        solidDue.push(card);
      }
    }

    const byWeightAndDue = (a: Card, b: Card) => {
      const ra = reviews.get(a.id);
      const rb = reviews.get(b.id);
      const wa = deriveMasteryWeight(ra);
      const wb = deriveMasteryWeight(rb);
      if (wa !== wb) return wa - wb;
      return (ra?.nextReviewAt ?? 0) - (rb?.nextReviewAt ?? 0);
    };

    const byDue = (a: Card, b: Card) => {
      const ra = reviews.get(a.id)?.nextReviewAt ?? 0;
      const rb = reviews.get(b.id)?.nextReviewAt ?? 0;
      return ra - rb;
    };

    weakReviewed.sort(byWeightAndDue);
    growthDue.sort(byWeightAndDue);
    solidDue.sort(byDue);
    upcomingWeak.sort(byWeightAndDue);
    upcomingGrowth.sort(byWeightAndDue);
    upcomingSolid.sort(byDue);

    const interleavedUpcoming = interleaveBuckets(
      upcomingWeak,
      upcomingGrowth,
      upcomingSolid
    );

    // Without a session limit, interleave reviewed due cards, then fresh cards, then interleaved upcoming
    if (typeof limit !== 'number' || limit <= 0) {
      return [
        ...interleaveBuckets(weakReviewed, growthDue, solidDue),
        ...weakFresh,
        ...interleavedUpcoming,
      ];
    }

    const weakPool = [...weakReviewed, ...weakFresh];
    const growthPool = [...growthDue];
    const solidPool = [...solidDue];

    // Weighted Mix target: 50% weak/falling, 30% growth, 20% consolidation
    const weakTarget = Math.round(limit * 0.5);
    const growthTarget = Math.round(limit * 0.3);
    const solidTarget = Math.max(limit - weakTarget - growthTarget, 0);

    const pickedWeak = weakPool.splice(0, weakTarget);
    const pickedGrowth = growthPool.splice(0, growthTarget);
    const pickedSolid = solidPool.splice(0, solidTarget);

    let remaining =
      limit - (pickedWeak.length + pickedGrowth.length + pickedSolid.length);

    // Backfill unused slots in priority order: weak -> growth -> solid -> upcoming
    if (remaining > 0 && weakPool.length > 0) {
      const extra = weakPool.splice(0, remaining);
      pickedWeak.push(...extra);
      remaining -= extra.length;
    }
    if (remaining > 0 && growthPool.length > 0) {
      const extra = growthPool.splice(0, remaining);
      pickedGrowth.push(...extra);
      remaining -= extra.length;
    }
    if (remaining > 0 && solidPool.length > 0) {
      const extra = solidPool.splice(0, remaining);
      pickedSolid.push(...extra);
      remaining -= extra.length;
    }
    const extraUpcoming =
      remaining > 0 ? interleavedUpcoming.slice(0, remaining) : [];

    // Interleave picked buckets so hard cards are spaced with growth/confidence cards
    return [
      ...interleaveBuckets(pickedWeak, pickedGrowth, pickedSolid),
      ...extraUpcoming,
    ].slice(0, limit);
  }

  recordReview(
    cardId: string,
    ownerId: string,
    outcome: SwipeOutcome,
    prev: ReviewRecord | undefined,
    nowMs: number,
    format?: DispatchFormat
  ): ReviewRecord {
    const prevWeight = deriveMasteryWeight(prev);
    const nextOutcomes = [...(prev?.recentOutcomes ?? []), outcome].slice(
      -MAX_RECENT_OUTCOMES
    );

    if (outcome === 'again') {
      // Smooth proportional decay instead of nuking strong cards back to 0
      const nextWeight = Math.max(0, Math.round(prevWeight * 0.6 - 10));
      const nextBox = Math.max(0, Math.min(5, Math.floor(nextWeight / 20)));
      return {
        cardId,
        ownerId,
        box: nextBox,
        streak: 0,
        lapses: (prev?.lapses ?? 0) + 1,
        masteryWeight: nextWeight,
        recentOutcomes: nextOutcomes,
        nextReviewAt: nowMs,
        lastReviewedAt: nowMs,
      };
    }

    // Stage-capped weight progression prevents Illusion of Competence in passive Learn mode
    // while NEVER downgrading an already-mastered card on got_it.
    let nextWeight: number;
    let nextBox: number;
    if (format === 'learn') {
      nextWeight = Math.max(prevWeight, 35);
      nextBox = Math.max(prev?.box ?? 0, 1);
    } else if (format === 'quiz') {
      const quizTargetWeight = Math.min(Math.max(prevWeight + 25, 60), 70);
      nextWeight = Math.max(prevWeight, quizTargetWeight);
      const quizTargetBox = Math.min(Math.max((prev?.box ?? 0) + 1, 2), 3);
      nextBox = Math.max(prev?.box ?? 0, quizTargetBox);
    } else {
      const gain = (prev?.streak ?? 0) >= 1 ? 22 : 18;
      nextWeight = Math.min(prevWeight + gain, 100);
      nextBox = Math.min((prev?.box ?? 0) + 1, LEITNER_INTERVAL_DAYS.length);
    }

    const intervalDays = LEITNER_INTERVAL_DAYS[Math.max(nextBox - 1, 0)];

    return {
      cardId,
      ownerId,
      box: nextBox,
      streak: (prev?.streak ?? 0) + 1,
      lapses: prev?.lapses ?? 0,
      masteryWeight: nextWeight,
      recentOutcomes: nextOutcomes,
      nextReviewAt: nowMs + intervalDays * DAY_MS,
      lastReviewedAt: nowMs,
    };
  }

  requeueMissedCard(
    remainingQueue: Card[],
    missedCard: Card,
    offset = 3
  ): Card[] {
    const deduped = remainingQueue.filter((c) => c.id !== missedCard.id);
    const insertAt = Math.min(Math.max(offset, 0), deduped.length);
    const next = [...deduped];
    next.splice(insertAt, 0, missedCard);
    return next;
  }
}
