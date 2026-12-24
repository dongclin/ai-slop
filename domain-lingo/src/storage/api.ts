import type { Card, ReviewRecord, UserPreferences } from '../domain/types';
import { zeroTrustApi } from '../services/apiClient';
import type { CardRepository, ProgressRepository } from './interface';

/**
 * Zero-Trust Backend-Only Repositories:
 * The browser NEVER accesses Firestore directly (firestore.rules is 100% deny-all).
 * Initial reads are hydrated centrally by /api/bootstrap; writes go through authenticated /api/* endpoints.
 */
export class ApiCardRepository implements CardRepository {
  async upsertCards(_ownerId: string, cards: Card[]): Promise<void> {
    if (cards.length === 0) return;
    const CHUNK_SIZE = 100;
    for (let i = 0; i < cards.length; i += CHUNK_SIZE) {
      await zeroTrustApi.upsertCards(cards.slice(i, i + CHUNK_SIZE));
    }
  }
}

export class ApiProgressRepository implements ProgressRepository {
  async saveReview(_ownerId: string, review: ReviewRecord): Promise<void> {
    await zeroTrustApi.saveReview(review);
  }

  async deleteReview(_ownerId: string, cardId: string): Promise<void> {
    await zeroTrustApi.deleteReview(cardId);
  }

  async setBookmark(
    _ownerId: string,
    cardId: string,
    starred: boolean
  ): Promise<void> {
    await zeroTrustApi.setBookmark(cardId, starred);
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
