import type { Card, ReviewRecord, UserPreferences } from '../domain/types';

export interface ProgressSnapshot {
  reviews: Map<string, ReviewRecord>;
  bookmarkedIds: Set<string>;
  preferences: UserPreferences | null;
}

export interface CardRepository {
  loadCards?(ownerId: string): Promise<Card[]>;
  upsertCards(ownerId: string, cards: Card[]): Promise<void>;
}

export interface ProgressRepository {
  loadProgress?(ownerId: string): Promise<ProgressSnapshot>;
  saveReview(ownerId: string, review: ReviewRecord): Promise<void>;
  deleteReview(ownerId: string, cardId: string): Promise<void>;
  setBookmark(ownerId: string, cardId: string, starred: boolean): Promise<void>;
  savePreferences(
    ownerId: string,
    prefs: Partial<Omit<UserPreferences, 'ownerId'>> & { ownerId?: string }
  ): Promise<void>;
}
