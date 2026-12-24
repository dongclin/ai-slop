// @vitest-environment jsdom
/**
 * TDD Guard for Standalone Sandbox Deck Injection (`--cards` / `__DOMAIN_LINGO_INITIAL_CARDS__`).
 * Ensures custom flashcard decks built via `build-sandbox.mjs --cards` load cleanly into the
 * real React app while preserving underlying `language` metadata (including `ja`) and keeping
 * Local Player strictly in-memory with zero localStorage persistence.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { Card } from '../domain/types';
import { sanitizeYouTubeUrl } from '../domain/validation';
import {
  isLocalPlayerMode,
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

  // Verifies injected custom cards replace default seeds, normalize missing fields, and preserve language="ja" in data model.
  it('loads normalized custom cards from __DOMAIN_LINGO_INITIAL_CARDS__ and preserves language metadata', () => {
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
    expect(received[0].language).toBe('ja');
    expect(received[0].clozeEn).toContain('____');
    expect(received[0].status).toBe('active');
    expect(received[0].origin).toBe('json_import');
  });

  // Verifies absent or invalid injected payloads fall back safely to built-in English seed cards.
  it('falls back to SANDBOX_SEED_CARDS when __DOMAIN_LINGO_INITIAL_CARDS__ is absent or invalid', () => {
    globalObj.__DOMAIN_LINGO_INITIAL_CARDS__ = [{ broken: true }];

    const repo = new SandboxCardRepository();
    let received: Card[] = [];
    repo.subscribeCards('sandbox_user', (cards) => {
      received = cards;
    });

    expect(received.map((c) => c.id)).toEqual(SANDBOX_SEED_CARDS.map((c) => c.id));
    expect(received.every((c) => c.language === 'en')).toBe(true);
  });

  // Verifies Local Player mode stays purely in-memory (zero localStorage writes) and strips non-YouTube phishing URLs.
  it('keeps cards and reviews strictly in-memory without writing localStorage in Local Player mode', async () => {
    globalObj.__DOMAIN_LINGO_LOCAL_PLAYER__ = true;
    expect(isLocalPlayerMode()).toBe(true);

    const repo = new SandboxCardRepository();
    const prog = new SandboxProgressRepository();
    await repo.upsertCards('sandbox_user', [
      {
        ...SANDBOX_SEED_CARDS[0],
        id: 'ephemeral-01',
        sourceUrl: 'https://evil.example.com/phish',
      },
    ]);
    await prog.saveReview('sandbox_user', {
      cardId: 'ephemeral-01',
      ownerId: 'sandbox_user',
      box: 2,
      streak: 1,
      lapses: 0,
      nextReviewAt: 123456,
      lastReviewedAt: 123000,
    });

    let currentCards: Card[] = [];
    repo.subscribeCards('sandbox_user', (cards) => {
      currentCards = cards;
    });
    expect(currentCards.find((c) => c.id === 'ephemeral-01')?.sourceUrl).toBe('');
    expect(window.localStorage.length).toBe(0);

    // A fresh page/repository instance starts clean without loading prior session cards
    const freshRepo = new SandboxCardRepository();
    let freshCards: Card[] = [];
    freshRepo.subscribeCards('sandbox_user', (cards) => {
      freshCards = cards;
    });
    expect(freshCards.find((c) => c.id === 'ephemeral-01')).toBeUndefined();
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
