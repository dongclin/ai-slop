import type { DispatchFormat, MasteryTrend, ReviewRecord } from './types';

export type CardStage = 'learn' | 'recall' | 'free_recall';
export type StageOverride = 'auto' | CardStage;

export interface MasteryBadgeInfo {
  label: string;
  weight: number;
  trend: MasteryTrend;
}

const LEGACY_BOX_WEIGHTS = [0, 35, 58, 75, 88, 96] as const;

/**
 * Derives a normalized 0..100 mastery weight from a ReviewRecord, falling back
 * smoothly to legacy Leitner box values for pre-v1.3 Firestore documents.
 */
export function deriveMasteryWeight(review: ReviewRecord | undefined): number {
  if (!review) return 0;
  if (typeof review.masteryWeight === 'number' && Number.isFinite(review.masteryWeight)) {
    return Math.min(Math.max(Math.round(review.masteryWeight), 0), 100);
  }
  const clampedBox = Math.min(Math.max(Math.round(review.box), 0), 5);
  return LEGACY_BOX_WEIGHTS[clampedBox];
}

/**
 * Computes the card's recent learning trend from its sliding window of up to 5 outcomes.
 */
export function computeMasteryTrend(review: ReviewRecord | undefined): MasteryTrend {
  if (!review) return 'new';
  const outcomes = review.recentOutcomes;
  if (Array.isArray(outcomes) && outcomes.length > 0) {
    const last = outcomes[outcomes.length - 1];
    const tail3 = outcomes.slice(-3);
    const recentMisses = tail3.filter((o) => o === 'again').length;
    if (last === 'again' && tail3.length >= 2 && recentMisses >= 2) {
      return 'struggling';
    }
    if (last === 'again') {
      return 'falling';
    }
    if (outcomes.length >= 2 && outcomes[outcomes.length - 2] === 'got_it') {
      return 'rising';
    }
    return 'steady';
  }

  // Legacy fallback when recentOutcomes is not yet populated
  if (review.lapses > 0 && review.box === 0) return 'falling';
  if (review.streak >= 2) return 'rising';
  return 'steady';
}

/**
 * Determines the optimal presentation format based on mastery weight and recent trend:
 * - low weight (<30) or struggling -> 'learn' (full sentence context)
 * - mid weight (30..59) or high-weight falling -> 'quiz' (4-choice warm-up / graceful step-down)
 * - mid-high weight (60..74) steady/rising -> 'recall' (independent cloze output)
 * - high weight (>=75) steady/rising -> 'free_recall' (zero-cloze scenario-only active retrieval)
 */
export function resolveDispatchFormat(
  review: ReviewRecord | undefined
): DispatchFormat {
  const weight = deriveMasteryWeight(review);
  const trend = computeMasteryTrend(review);

  if (weight < 30 || trend === 'struggling') {
    return 'learn';
  }
  if (weight < 60 || trend === 'falling') {
    return 'quiz';
  }
  if (weight >= 75) {
    return 'free_recall';
  }
  return 'recall';
}

/**
 * Resolves swipe-only card stage (Learn vs Recall vs Free Recall) for pure swipe mode or manual overrides.
 */
export function resolveCardStage(
  review: ReviewRecord | undefined,
  override: StageOverride = 'auto'
): CardStage {
  if (override === 'learn' || override === 'recall' || override === 'free_recall') {
    return override;
  }
  const format = resolveDispatchFormat(review);
  if (format === 'learn') return 'learn';
  if (format === 'free_recall') return 'free_recall';
  return 'recall';
}

/**
 * Formats a compact Traditional Chinese badge communicating mastery weight & recent trend.
 */
export function formatMasteryBadge(review: ReviewRecord | undefined): MasteryBadgeInfo {
  const weight = deriveMasteryWeight(review);
  const trend = computeMasteryTrend(review);

  if (trend === 'new') {
    return { label: '新卡', weight, trend };
  }
  if (trend === 'struggling') {
    return { label: `卡關 ${weight}% ↕`, weight, trend };
  }
  const arrow = trend === 'rising' ? '↑' : trend === 'falling' ? '↓' : '→';
  return { label: `熟練 ${weight}% ${arrow}`, weight, trend };
}
