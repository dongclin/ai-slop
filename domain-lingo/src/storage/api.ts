import type { Card, ReviewRecord, UserPreferences } from '../domain/types';
import { zeroTrustApi } from '../services/apiClient';
import type {
  CardRepository,
  ProgressRepository,
  Unsubscribe,
} from './interface';

/**
 * Zero-Trust Backend-Only Repositories:
 * The browser NEVER accesses Firestore directly (firestore.rules is 100% deny-all).
 * All reads and writes go through authenticated /api/* endpoints on Cloud Run.
 */
export class ApiCardRepository implements CardRepository {
  subscribeCards(
    _ownerId: string,
    _onData: (cards: Card[], meta?: { fromCache: boolean }) => void,
    _onError: (err: Error) => void
  ): Unsubscribe {
    // Hydrated centrally by /api/bootstrap in useStudyApp
    return () => {};
  }

  async upsertCards(_ownerId: string, cards: Card[]): Promise<void> {
    if (cards.length === 0) return;
    const CHUNK_SIZE = 100;
    for (let i = 0; i < cards.length; i += CHUNK_SIZE) {
      await zeroTrustApi.upsertCards(cards.slice(i, i + CHUNK_SIZE));
    }
  }
}

export class ApiProgressRepository implements ProgressRepository {
  subscribeReviews(
    _ownerId: string,
    _onData: (reviews: Map<string, ReviewRecord>) => void,
    _onError: (err: Error) => void
  ): Unsubscribe {
    return () => {};
  }

  async saveReview(_ownerId: string, review: ReviewRecord): Promise<void> {
    await zeroTrustApi.saveReview(review);
  }

  async deleteReview(_ownerId: string, cardId: string): Promise<void> {
    await zeroTrustApi.deleteReview(cardId);
  }

  subscribeBookmarks(
    _ownerId: string,
    _onData: (bookmarkedIds: Set<string>) => void,
    _onError: (err: Error) => void
  ): Unsubscribe {
    return () => {};
  }

  async setBookmark(
    _ownerId: string,
    cardId: string,
    starred: boolean
  ): Promise<void> {
    await zeroTrustApi.setBookmark(cardId, starred);
  }

  subscribePreferences(
    _ownerId: string,
    _onData: (prefs: UserPreferences | null) => void,
    _onError: (err: Error) => void
  ): Unsubscribe {
    return () => {};
  }

  async savePreferences(_ownerId: string, prefs: UserPreferences): Promise<void> {
    await zeroTrustApi.savePreferences({
      displayMode: prefs.displayMode,
      speechRate: prefs.speechRate,
      spreadsheetId: prefs.spreadsheetId,
      lastSyncedAt: prefs.lastSyncedAt,
    });
  }
}
