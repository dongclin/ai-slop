import type { Card, ReviewRecord, UserPreferences } from '../domain/types';

export type Unsubscribe = () => void;

export interface CardRepository {
  subscribeCards(
    ownerId: string,
    onData: (cards: Card[], meta?: { fromCache: boolean }) => void,
    onError: (err: Error) => void
  ): Unsubscribe;
  upsertCards(ownerId: string, cards: Card[]): Promise<void>;
}

export interface ProgressRepository {
  subscribeReviews(
    ownerId: string,
    onData: (reviews: Map<string, ReviewRecord>) => void,
    onError: (err: Error) => void
  ): Unsubscribe;
  saveReview(ownerId: string, review: ReviewRecord): Promise<void>;
  deleteReview(ownerId: string, cardId: string): Promise<void>;
  subscribeBookmarks(
    ownerId: string,
    onData: (bookmarkedIds: Set<string>) => void,
    onError: (err: Error) => void
  ): Unsubscribe;
  setBookmark(ownerId: string, cardId: string, starred: boolean): Promise<void>;
  subscribePreferences(
    ownerId: string,
    onData: (prefs: UserPreferences | null) => void,
    onError: (err: Error) => void
  ): Unsubscribe;
  savePreferences(ownerId: string, prefs: UserPreferences): Promise<void>;
}
