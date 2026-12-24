// @vitest-environment jsdom
/**
 * TDD Guard for Standalone Sandbox Deck Injection (`--cards` / `__DOMAIN_LINGO_INITIAL_CARDS__`).
 * Ensures custom flashcard decks built via `build-sandbox.mjs --cards` load cleanly into the
 * real React app without breaking default sandbox fallback or JA-only workspace detection.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { Card } from '../domain/types';
import { sanitizeYouTubeUrl } from '../domain/validation';
import {
  isLocalPlayerMode,
  resetLocalPlayerStorage,
  resolveSandboxDefaultLanguage,
  SANDBOX_SEED_CARDS,
  SandboxCardRepository,
  SandboxProgressRepository,
} from './sandboxRepo';

const globalObj = globalThis as {
  __DOMAIN_LINGO_INITIAL_CARDS__?: unknown;
  __DOMAIN_LINGO_LOCAL_PLAYER__?: boolean;
};

describe('SandboxCardRepository custom deck injection', () => {
  afterEach(() => {
    delete globalObj.__DOMAIN_LINGO_INITIAL_CARDS__;
    delete globalObj.__DOMAIN_LINGO_LOCAL_PLAYER__;
    window.localStorage.clear();
  });

  // Verifies injected custom cards replace default seeds, normalize missing fields, and auto-select JA workspace when JA-only.
  it('loads normalized custom cards from __DOMAIN_LINGO_INITIAL_CARDS__ and detects JA-only deck language', () => {
    globalObj.__DOMAIN_LINGO_INITIAL_CARDS__ = [
      {
        id: 'ja-yt-01',
        topic: '日常口語',
        language: 'ja',
        sourceTitle: 'Custom Japanese Talk',
        sourceUrl: 'https://youtu.be/dQw4w9WgXcQ?t=42',
        timestamp: '00:42',
        endTimestamp: '00:48',
        scenarioZh: '表達忍不住笑出來',
        answerPhrase: '思わず笑ってしまった',
        fullSentenceEn: 'あまりにも面白くて、思わず笑ってしまった。',
        plainEn: 'おもわず わらってしまった｜つい わらった',
        nuanceZh: '「思わず」表示非刻意、下意識做出某反應。',
        cardType: 'frame',
      },
    ];

    const repo = new SandboxCardRepository();
    let received: Card[] = [];
    repo.subscribeCards('sandbox_user', (cards) => {
      received = cards;
    });

    expect(received).toHaveLength(1);
    expect(received[0].id).toBe('ja-yt-01');
    expect(received[0].clozeEn).toContain('____');
    expect(received[0].status).toBe('active');
    expect(received[0].origin).toBe('json_import');
    expect(resolveSandboxDefaultLanguage()).toBe('ja');
  });

  // Verifies absent or invalid injected payloads fall back safely to built-in seed cards and default EN language.
  it('falls back to SANDBOX_SEED_CARDS when __DOMAIN_LINGO_INITIAL_CARDS__ is absent or invalid', () => {
    globalObj.__DOMAIN_LINGO_INITIAL_CARDS__ = [{ broken: true }];

    const repo = new SandboxCardRepository();
    let received: Card[] = [];
    repo.subscribeCards('sandbox_user', (cards) => {
      received = cards;
    });

    expect(received.map((c) => c.id)).toEqual(SANDBOX_SEED_CARDS.map((c) => c.id));
    expect(resolveSandboxDefaultLanguage()).toBe('en');
  });

  // Verifies Local Player mode persists cards & reviews in namespaced localStorage and resets cleanly.
  it('persists cards and reviews to namespaced localStorage in Local Player mode and resets cleanly', async () => {
    globalObj.__DOMAIN_LINGO_LOCAL_PLAYER__ = true;
    expect(isLocalPlayerMode()).toBe(true);

    const repo1 = new SandboxCardRepository();
    const prog1 = new SandboxProgressRepository();
    await repo1.upsertCards('sandbox_user', [
      {
        ...SANDBOX_SEED_CARDS[0],
        id: 'persisted-01',
        sourceUrl: 'https://evil.example.com/phish',
      },
    ]);
    await prog1.saveReview('sandbox_user', {
      cardId: 'persisted-01',
      ownerId: 'sandbox_user',
      box: 2,
      streak: 1,
      lapses: 0,
      nextReviewAt: 123456,
      lastReviewedAt: 123000,
    });

    // Fresh instances must hydrate persisted cards (with phishing URL stripped) and review progress
    const repo2 = new SandboxCardRepository();
    const prog2 = new SandboxProgressRepository();
    let hydratedCards: Card[] = [];
    let reviewBox = 0;
    repo2.subscribeCards('sandbox_user', (cards) => {
      hydratedCards = cards;
    });
    prog2.subscribeReviews('sandbox_user', (reviews) => {
      reviewBox = reviews.get('persisted-01')?.box ?? 0;
    });

    const persisted = hydratedCards.find((c) => c.id === 'persisted-01');
    expect(persisted).toBeDefined();
    expect(persisted?.sourceUrl).toBe('');
    expect(reviewBox).toBe(2);
    expect(window.localStorage.getItem('domain-lingo:player:cards')).toBeTruthy();

    resetLocalPlayerStorage();
    expect(window.localStorage.getItem('domain-lingo:player:cards')).toBeNull();
  });

  // Verifies sanitizeYouTubeUrl rejects non-YouTube phishing domains while allowing canonical YouTube links.
  it('restricts sanitizeYouTubeUrl to official YouTube domains', () => {
    expect(sanitizeYouTubeUrl('https://youtu.be/O_zcc6Xl12g?t=22')).toBe(
      'https://youtu.be/O_zcc6Xl12g?t=22'
    );
    expect(sanitizeYouTubeUrl('https://www.youtube.com/watch?v=O_zcc6Xl12g')).toBe(
      'https://www.youtube.com/watch?v=O_zcc6Xl12g'
    );
    expect(sanitizeYouTubeUrl('https://evil.example.com/watch?v=O_zcc6Xl12g')).toBe('');
    expect(sanitizeYouTubeUrl('javascript:alert(1)')).toBe('');
  });
});
