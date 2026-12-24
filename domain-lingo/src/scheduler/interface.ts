import type {
  Card,
  DispatchFormat,
  ReviewRecord,
  SwipeOutcome,
} from '../domain/types';

export interface SessionFilterOptions {
  topic?: string;
  sourceTitle?: string;
  dueOnly?: boolean;
  limit?: number;
}

export interface ReviewScheduler {
  buildSessionQueue(
    cards: Card[],
    reviews: Map<string, ReviewRecord>,
    nowMs: number,
    options?: SessionFilterOptions
  ): Card[];
  recordReview(
    cardId: string,
    ownerId: string,
    outcome: SwipeOutcome,
    prev: ReviewRecord | undefined,
    nowMs: number,
    format?: DispatchFormat
  ): ReviewRecord;
  requeueMissedCard(
    remainingQueue: Card[],
    missedCard: Card,
    offset?: number
  ): Card[];
}
