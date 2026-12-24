// @vitest-environment jsdom
/**
 * TDD Guard for Standalone Sandbox Deck Injection (`--cards` / `__DOMAIN_LINGO_INITIAL_CARDS__`).
 * Ensures custom flashcard decks built via `build-sandbox.mjs --cards` load cleanly into the
 * real React app without breaking default sandbox fallback or JA-only workspace detection.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { Card } from '../domain/types';
import {
  resolveSandboxDefaultLanguage,
  SANDBOX_SEED_CARDS,
  SandboxCardRepository,
} from './sandboxRepo';

const globalObj = globalThis as { __DOMAIN_LINGO_INITIAL_CARDS__?: unknown };

describe('SandboxCardRepository custom deck injection', () => {
  afterEach(() => {
    delete globalObj.__DOMAIN_LINGO_INITIAL_CARDS__;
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
});
