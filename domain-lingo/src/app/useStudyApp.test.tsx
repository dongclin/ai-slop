import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInMock = vi.fn();

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (user: null) => void) => {
    cb(null);
    return () => {};
  },
}));

vi.mock('../services/firebase', () => ({
  auth: { currentUser: null },
  getStandaloneBrowserUrl: () => 'https://example.run.app/',
  isEmbeddedPreview: () => false,
  SignInPopupFallbackError: class extends Error {
    code = '';
    standaloneUrl = '';
  },
  signInWithGoogle: (...args: unknown[]) => signInMock(...args),
  signOutUser: vi.fn(),
}));

import type { Card, ReviewRecord } from '../domain/types';
import { SessionLeitnerScheduler } from '../scheduler/leitner';
import { useDeckSelectors } from './hooks/useDeckSelectors';
import { formatUserError, useStudyApp } from './useStudyApp';

describe('useStudyApp guest isolation & error sanitization', () => {
  beforeEach(() => {
    signInMock.mockReset();
  });

  it('sanitizes raw Firestore JSON errors cleanly (C3)', () => {
    expect(
      formatUserError(
        new Error('{"code":"permission-denied","operationType":"write"}'),
        'fallback'
      )
    ).toBe('資料同步暫時失敗，請確認網路連線或重新登入後再試。');
  });

  // Guards guest isolation and ensures new sessions default to detail display mode.
  it('starts logged-out visitors with zero preloaded personal cards and detail display mode by default', () => {
    const { result } = renderHook(() => useStudyApp());
    expect(result.current.cards).toHaveLength(0);
    expect(result.current.displayMode).toBe('detail');
    expect(signInMock).not.toHaveBeenCalled();
  });

  // Guards per-source overall familiarity aggregation (average deriveMasteryWeight across active/archived cards).
  it('computes average masteryPercent per source for active and archived decks', () => {
    const baseCard = (id: string, sourceTitle: string, status: Card['status']): Card => ({
      id,
      topic: 'AI Engineering',
      sourceTitle,
      sourceUrl: 'https://youtu.be/oUxt3qG3QvE',
      timestamp: '00:10',
      scenarioZh: '情境',
      clozeEn: 'A ____ sentence.',
      answerPhrase: 'test',
      fullSentenceEn: 'A test sentence.',
      plainEn: 'simple',
      nuanceZh: '語感',
      cardType: 'term',
      language: 'en',
      status,
      createdAt: '2026-12-29',
      origin: 'automation',
    });

    const cards: Card[] = [
      baseCard('c1', 'Active Deck', 'active'),
      baseCard('c2', 'Active Deck', 'active'),
      baseCard('c3', 'Archived Deck', 'archived'),
    ];
    const reviews = new Map<string, ReviewRecord>([
      [
        'c1',
        {
          cardId: 'c1',
          ownerId: 'u1',
          box: 3,
          streak: 2,
          lapses: 0,
          masteryWeight: 80,
          nextReviewAt: 1000,
          lastReviewedAt: 500,
        },
      ],
      // c2 has no review -> 0% mastery; average of 80 and 0 = 40%
      [
        'c3',
        {
          cardId: 'c3',
          ownerId: 'u1',
          box: 4,
          streak: 4,
          lapses: 0,
          masteryWeight: 92,
          nextReviewAt: 2000,
          lastReviewedAt: 500,
        },
      ],
    ]);

    const { result } = renderHook(() =>
      useDeckSelectors({
        cards,
        reviews,
        activeTopic: 'ALL',
        activeSource: 'ALL',
        nowTick: 1000,
        scheduler: new SessionLeitnerScheduler(),
      })
    );

    expect(result.current.sourceMetadata.get('Active Deck')?.masteryPercent).toBe(40);
    expect(result.current.archivedSources[0]?.masteryPercent).toBe(92);
  });
});
