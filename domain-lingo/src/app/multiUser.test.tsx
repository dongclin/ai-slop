import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card, ReviewRecord, UserPreferences } from '../domain/types';
import { JsonPasteIngestor } from '../ingestors/jsonPaste';
import { SessionLeitnerScheduler } from '../scheduler/leitner';
import type { CardRepository, ProgressRepository } from '../storage/interface';
import { TEST_CARDS as SEED_CARDS } from '../test/fixtures';

type MockUser = { uid: string; email: string } | null;

const { mockAuth, authRef } = vi.hoisted(() => ({
  mockAuth: { currentUser: null as MockUser },
  authRef: { listener: null as ((u: MockUser) => void) | null },
}));

// Strict owner-isolated in-memory database mirroring backend UID partitioning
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
        const prev = store.prefs.get(ownerId) ?? {
          ownerId,
          displayMode: 'detail',
          speechRate: 1.0,
        };
        store.prefs.set(ownerId, { ...prev, ...prefs, ownerId });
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
  getStandaloneBrowserUrl: () => 'https://example.run.app/',
  isEmbeddedPreview: () => false,
  SignInPopupFallbackError: class extends Error {
    code = '';
    standaloneUrl = '';
  },
  signInWithGoogle: vi.fn(),
  signOutUser: vi.fn(async () => {
    mockAuth.currentUser = null;
    authRef.listener?.(null);
  }),
}));

vi.mock('./container', () => ({
  getAppContainer: () => {
    const { cardRepo, progressRepo } = store.createRepos();
    return {
      scheduler: new SessionLeitnerScheduler(),
      cardRepo,
      progressRepo,
      speech: { isSupported: () => false, speak: vi.fn(), stop: vi.fn() },
      ingestors: [new JsonPasteIngestor()],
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
  });

  it('keeps Test Account A and Test Account B 100% isolated across cards, reviews, bookmarks, and display preferences', async () => {
    // Pre-populate Test Account A with 2 personal cards & detail displayMode
    store.cards.set('user_alpha', [SEED_CARDS[0], SEED_CARDS[1]]);
    store.prefs.set('user_alpha', {
      ownerId: 'user_alpha',
      displayMode: 'detail',
      speechRate: 0.85,
    });

    const { result } = renderHook(() => useStudyApp());

    // 1. Logged-out visitor sees ZERO cards
    expect(result.current.cards).toHaveLength(0);

    // 2. Test Account A logs in -> sees only Account A's 2 seeded cards & preferences
    await act(async () => {
      switchTestAccount({ uid: 'user_alpha', email: 'alpha@test.dev' });
    });
    expect(result.current.cards.map((c) => c.id)).toEqual([
      SEED_CARDS[0].id,
      SEED_CARDS[1].id,
    ]);
    expect(result.current.displayMode).toBe('detail');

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

    await act(async () => {
      switchTestAccount({ uid: 'user_beta', email: 'beta@test.dev' });
    });

    // Account B MUST start completely empty
    expect(result.current.cards).toHaveLength(0);
    expect(result.current.reviews.size).toBe(0);
    expect(result.current.bookmarkedIds.size).toBe(0);

    // Account B imports their own custom card, swipes & bookmarks it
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
      await result.current.handleToggleDisplayMode('compact');
    });

    expect(result.current.cards.map((c) => c.id)).toEqual(['beta-finance-01']);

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
    expect(result.current.displayMode).toBe('detail');
  });
});
