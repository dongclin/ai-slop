import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card, ReviewRecord, UserPreferences } from '../domain/types';
import { JsonPasteIngestor } from '../ingestors/jsonPaste';
import { SessionLeitnerScheduler } from '../scheduler/leitner';
import { TEST_CARDS as SEED_CARDS } from '../test/fixtures';
import type { CardRepository, ProgressRepository } from '../storage/interface';

type MockUser = { uid: string; email: string } | null;

const { mockAuth, authRef } = vi.hoisted(() => ({
  mockAuth: { currentUser: null as MockUser },
  authRef: { listener: null as ((u: MockUser) => void) | null },
}));

// Strict owner-isolated in-memory database mirroring firestore.rules partitioning
class IsolatedMultiTenantStore {
  cards = new Map<string, Card[]>();
  reviews = new Map<string, Map<string, ReviewRecord>>();
  bookmarks = new Map<string, Set<string>>();
  prefs = new Map<string, UserPreferences>();

  createRepos(): { cardRepo: CardRepository; progressRepo: ProgressRepository } {
    const store = this;
    const cardRepo: CardRepository = {
      async loadCards(ownerId) {
        return [...(store.cards.get(ownerId) ?? [])];
      },
      async upsertCards(ownerId, incoming) {
        const existing = new Map((store.cards.get(ownerId) ?? []).map((c) => [c.id, c]));
        for (const c of incoming) existing.set(c.id, c);
        store.cards.set(ownerId, Array.from(existing.values()));
      },
    };
    const progressRepo: ProgressRepository = {
      async loadProgress(ownerId) {
        return {
          reviews: new Map(store.reviews.get(ownerId) ?? []),
          bookmarkedIds: new Set(store.bookmarks.get(ownerId) ?? []),
          preferences: store.prefs.get(ownerId) ?? null,
        };
      },
      async saveReview(ownerId, review) {
        const m = new Map(store.reviews.get(ownerId) ?? []);
        m.set(review.cardId, review);
        store.reviews.set(ownerId, m);
      },
      async deleteReview(ownerId, cardId) {
        const m = new Map(store.reviews.get(ownerId) ?? []);
        m.delete(cardId);
        store.reviews.set(ownerId, m);
      },
      async setBookmark(ownerId, cardId, starred) {
        const s = new Set(store.bookmarks.get(ownerId) ?? []);
        if (starred) s.add(cardId);
        else s.delete(cardId);
        store.bookmarks.set(ownerId, s);
      },
      async savePreferences(ownerId, prefs) {
        store.prefs.set(ownerId, prefs);
      },
    };
    return { cardRepo, progressRepo };
  }
}

let store = new IsolatedMultiTenantStore();

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (user: MockUser) => void) => {
    authRef.listener = cb;
    cb(mockAuth.currentUser);
    return () => {
      authRef.listener = null;
    };
  },
}));

vi.mock('../services/firebase', () => ({
  auth: mockAuth,
  db: {},
  getStandaloneBrowserUrl: () => 'https://example.run.app/',
  isEmbeddedPreview: () => false,
  SignInPopupFallbackError: class extends Error {
    code = '';
    standaloneUrl = '';
  },
  signInWithGoogle: async () => mockAuth.currentUser,
  signOutUser: async () => {
    mockAuth.currentUser = null;
    authRef.listener?.(null);
  },
}));

vi.mock('./container', () => ({
  getAppContainer: () => {
    const repos = store.createRepos();
    return {
      ...repos,
      scheduler: new SessionLeitnerScheduler(),
      speech: { isSupported: () => false, speak: vi.fn(), stop: vi.fn() },
      ingestors: [new JsonPasteIngestor()],
      createSheetsSource: vi.fn(),
    };
  },
}));

import { useStudyApp } from './useStudyApp';

function switchTestAccount(user: MockUser) {
  mockAuth.currentUser = user;
  authRef.listener?.(user);
}

describe('Multi-User Isolation (Test Account A vs Test Account B)', () => {
  beforeEach(() => {
    store = new IsolatedMultiTenantStore();
    mockAuth.currentUser = null;
    authRef.listener = null;

    // Seed Account A's private DB with Syntax #1064 video & private Sheet
    store.cards.set('user_alpha', [SEED_CARDS[0], SEED_CARDS[1]]);
    store.prefs.set('user_alpha', {
      ownerId: 'user_alpha',
      displayMode: 'detail',
      speechRate: 0.85,
      spreadsheetId: 'sheet-alpha-private-12345',
      lastSyncedAt: null,
    });
  });

  it('keeps Test Account A and Test Account B 100% isolated across cards, reviews, bookmarks, and personal Sheet URLs', async () => {
    const { result } = renderHook(() => useStudyApp());

    // 1. Logged-out visitor sees ZERO cards and NO private Sheet URL
    expect(result.current.cards).toHaveLength(0);
    expect(result.current.spreadsheetUrl).toBeNull();

    // 2. Test Account A logs in -> sees only Account A's 2 seeded cards & private Sheet
    await act(async () => {
      switchTestAccount({ uid: 'user_alpha', email: 'alpha@test.dev' });
    });
    expect(result.current.cards.map((c) => c.id)).toEqual([
      SEED_CARDS[0].id,
      SEED_CARDS[1].id,
    ]);
    expect(result.current.spreadsheetUrl).toContain('sheet-alpha-private-12345');

    act(() => {
      result.current.startSession(true, 'auto');
    });
    await act(async () => {
      await result.current.handleSwipe('got_it', 'learn');
      await result.current.handleToggleBookmark(SEED_CARDS[0].id);
    });
    expect(result.current.reviews.get(SEED_CARDS[0].id)?.masteryWeight).toBe(35);
    expect(result.current.bookmarkedIds.has(SEED_CARDS[0].id)).toBe(true);

    // 3. Sign out Account A and sign in as brand-new Test Account B
    await act(async () => {
      await result.current.handleSignOutClick();
    });
    expect(result.current.cards).toHaveLength(0);
    expect(result.current.reviews.size).toBe(0);
    expect(result.current.bookmarkedIds.size).toBe(0);
    expect(result.current.spreadsheetUrl).toBeNull();

    await act(async () => {
      switchTestAccount({ uid: 'user_beta', email: 'beta@test.dev' });
    });

    // Account B MUST start completely empty (no Syntax #1064 video, no Account A Sheet)
    expect(result.current.cards).toHaveLength(0);
    expect(result.current.reviews.size).toBe(0);
    expect(result.current.bookmarkedIds.size).toBe(0);
    expect(result.current.spreadsheetUrl).toBeNull();

    // Account B imports their own custom card, binds their own Sheet, swipes & bookmarks it
    const betaPack = JSON.stringify([
      {
        id: 'beta-finance-01',
        topic: 'Finance',
        sourceTitle: 'Beta Earnings Call',
        scenarioZh: '財報會議提到毛利率穩健擴張',
        clozeEn: 'Our gross margin ____ ____ this quarter.',
        answerPhrase: 'expanded steadily',
        fullSentenceEn: 'Our gross margin expanded steadily this quarter.',
      },
    ]);

    await act(async () => {
      await result.current.handleImportPack(betaPack);
      await result.current.handleSaveSpreadsheetId(
        'https://docs.google.com/spreadsheets/d/sheet-beta-private-98765/edit'
      );
    });

    expect(result.current.cards.map((c) => c.id)).toEqual(['beta-finance-01']);
    expect(result.current.spreadsheetUrl).toContain('sheet-beta-private-98765');

    act(() => {
      result.current.startSession(true, 'auto');
    });
    await act(async () => {
      await result.current.handleSwipe('got_it', 'learn');
      await result.current.handleToggleBookmark('beta-finance-01');
    });

    // 4. Switch back to Account A -> Account A's DB is 100% untouched by Account B
    await act(async () => {
      switchTestAccount({ uid: 'user_alpha', email: 'alpha@test.dev' });
    });
    expect(result.current.cards.map((c) => c.id)).toEqual([
      SEED_CARDS[0].id,
      SEED_CARDS[1].id,
    ]);
    expect(result.current.cards.some((c) => c.id === 'beta-finance-01')).toBe(false);
    expect(result.current.reviews.get(SEED_CARDS[0].id)?.masteryWeight).toBe(35);
    expect(result.current.reviews.has('beta-finance-01')).toBe(false);
    expect(result.current.bookmarkedIds.has(SEED_CARDS[0].id)).toBe(true);
    expect(result.current.bookmarkedIds.has('beta-finance-01')).toBe(false);
    expect(result.current.spreadsheetUrl).toContain('sheet-alpha-private-12345');
  });
});
