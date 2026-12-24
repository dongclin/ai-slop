/**
 * Zero-GCP Full-Stack Local Staging E2E Suite
 *
 * High-level purpose:
 * - Proves contributors can run and verify the real Express BFF + InMemoryFirestore
 *   end-to-end with zero GCP credentials, Firebase setup, or billable AI calls.
 * - Catches real frontend <-> backend contract regressions (auth allowlist, multi-tenant
 *   isolation, compliant zero-scraping ingest, SRS persistence, and source lifecycle)
 *   before code is pushed or deployed to Cloud Run preview.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { setLocalDevPersona } from '../src/services/localDevAuth';
import { startDevServer } from './devServer.mjs';

describe('Zero-GCP Local Staging Full-Stack E2E (Real TCP Express BFF + InMemoryFirestore)', () => {
  let baseUrl = '';
  let closeServer: (() => Promise<void>) | null = null;
  const nativeFetch = globalThis.fetch.bind(globalThis);

  beforeAll(async () => {
    const started = await startDevServer({ port: 0, disableRateLimit: true });
    baseUrl = started.baseUrl;
    closeServer = started.close;
  });

  afterAll(async () => {
    if (closeServer) {
      await closeServer();
    }
  });

  beforeEach(async () => {
    const res = await nativeFetch(`${baseUrl}/dev/reset`, { method: 'POST' });
    expect(res.status).toBe(200);
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = nativeFetch;
    delete (globalThis as Record<string, unknown>).__LOCAL_DEV_AUTH__;
  });

  /**
   * Purpose: Verify Zero-Trust perimeter gates at the real HTTP boundary.
   * Prevents accidental removal of Bearer token checks or allowlist rejection.
   */
  it('enforces Zero-Trust auth gates (401 unauth, 403 non-allowlisted stranger) and serves /healthz', async () => {
    const health = await nativeFetch(`${baseUrl}/healthz`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok' });

    const unauth = await nativeFetch(`${baseUrl}/api/bootstrap`);
    expect(unauth.status).toBe(401);

    const stranger = await nativeFetch(`${baseUrl}/api/bootstrap`, {
      headers: { Authorization: 'Bearer dev-token-stranger' },
    });
    expect(stranger.status).toBe(403);
    const strangerBody = await stranger.json();
    expect(strangerBody.error).toBe('NOT_ALLOWLISTED');
  });

  /**
   * Purpose: Verify the full authenticated study & material lifecycle over real HTTP.
   * Prevents broken API contracts, quota accounting drift, or cross-tenant data leaks.
   */
  it('runs the full owner lifecycle (bootstrap -> ingest -> review -> bookmark -> prefs -> source rename/archive/delete) while isolating friend', async () => {
    const ownerHeaders = {
      Authorization: 'Bearer dev-token-owner',
      'Content-Type': 'application/json',
    };
    const friendHeaders = {
      Authorization: 'Bearer dev-token-friend',
      'Content-Type': 'application/json',
    };

    // 1. Owner bootstrap gets bilingual seeded starter cards
    const bootRes = await nativeFetch(`${baseUrl}/api/bootstrap`, { headers: ownerHeaders });
    expect(bootRes.status).toBe(200);
    const boot = await bootRes.json();
    expect(boot.email).toBe('dev-owner@domain-lingo.local');
    expect(boot.cards.length).toBeGreaterThanOrEqual(5);
    expect(boot.cards.some((c: { language?: string }) => c.language === 'en')).toBe(true);
    expect(boot.cards.some((c: { language?: string }) => c.language === 'ja')).toBe(true);
    expect(boot.bookmarkedIds).toContain('local-en-01');

    // 2. Friend bootstrap sees ZERO owner cards (strict tenant isolation)
    const friendBoot = await (
      await nativeFetch(`${baseUrl}/api/bootstrap`, { headers: friendHeaders })
    ).json();
    expect(friendBoot.cards).toEqual([]);
    expect(friendBoot.bookmarkedIds).toEqual([]);

    // 3. Compliant YouTube ingest: missing transcript & allowDirectVideo=false -> 422 without consuming quota
    const noTranscriptRes = await nativeFetch(`${baseUrl}/api/ingest/youtube`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ' }),
    });
    expect(noTranscriptRes.status).toBe(422);

    // 4. Transcript-based YouTube ingest -> 200, persists cards & increments quota
    const ingestRes = await nativeFetch(`${baseUrl}/api/ingest/youtube`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
        language: 'en',
        topicHint: 'Local E2E',
        transcriptText: '[00:42] Running the full end-to-end loop locally keeps onboarding fast.',
      }),
    });
    expect(ingestRes.status).toBe(200);
    const ingestBody = await ingestRes.json();
    expect(ingestBody.count).toBe(1);
    expect(ingestBody.topic).toBe('Local E2E');
    expect(ingestBody.quota.weeklyUsed).toBe(1);
    const createdCardId = ingestBody.cards[0].id as string;
    const createdSourceTitle = ingestBody.sourceTitle as string;

    // 5. Save review, bookmark, and preferences
    const revRes = await nativeFetch(`${baseUrl}/api/reviews/${encodeURIComponent(createdCardId)}`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({
        box: 1,
        streak: 1,
        lapses: 0,
        masteryWeight: 62,
        recentOutcomes: ['got_it'],
        nextReviewAt: Date.now() + 86_400_000,
        lastReviewedAt: Date.now(),
      }),
    });
    expect(revRes.status).toBe(200);

    const bmRes = await nativeFetch(`${baseUrl}/api/bookmarks/${encodeURIComponent(createdCardId)}`, {
      method: 'PUT',
      headers: ownerHeaders,
    });
    expect(bmRes.status).toBe(200);

    const prefRes = await nativeFetch(`${baseUrl}/api/preferences`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({
        displayMode: 'detail',
        speechRate: 0.85,
        spreadsheetId: '',
        lastSyncedAt: null,
      }),
    });
    expect(prefRes.status).toBe(200);

    // 6. Rename -> Archive -> Delete source lifecycle
    const renamedTitle = 'Renamed Staging Material';
    const renameRes = await nativeFetch(`${baseUrl}/api/sources/rename`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ oldTitle: createdSourceTitle, newTitle: renamedTitle }),
    });
    expect(renameRes.status).toBe(200);

    const archiveRes = await nativeFetch(`${baseUrl}/api/sources/archive`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ sourceTitle: renamedTitle, archived: true }),
    });
    expect(archiveRes.status).toBe(200);

    const afterArchive = await (
      await nativeFetch(`${baseUrl}/api/bootstrap`, { headers: ownerHeaders })
    ).json();
    expect(afterArchive.preferences.displayMode).toBe('detail');
    expect(afterArchive.bookmarkedIds).toContain(createdCardId);
    expect(
      afterArchive.cards.find((c: { id: string }) => c.id === createdCardId)?.status
    ).toBe('archived');

    const deleteRes = await nativeFetch(`${baseUrl}/api/sources/delete`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ sourceTitle: renamedTitle }),
    });
    expect(deleteRes.status).toBe(200);
    const deleteBody = await deleteRes.json();
    expect(deleteBody.deletedCards).toBe(1);

    const afterDelete = await (
      await nativeFetch(`${baseUrl}/api/bootstrap`, { headers: ownerHeaders })
    ).json();
    expect(
      afterDelete.cards.some((c: { id: string }) => c.id === createdCardId)
    ).toBe(false);
    expect(afterDelete.bookmarkedIds).not.toContain(createdCardId);
  });

  /**
   * Purpose: Exercise the REAL React <App /> against the REAL Express BFF over TCP.
   * Catches frontend auth-state bugs (such as 403 allowlist rejection getting wiped out
   * by forced sign-out) and verifies multi-tenant persona switching in the actual UI.
   */
  it('wires real React <App /> to real Express BFF across Owner -> Friend (isolated) -> Stranger (persistent 403 block screen)', async () => {
    (globalThis as Record<string, unknown>).__LOCAL_DEV_AUTH__ = true;
    setLocalDevPersona('owner');

    // Forward relative /api/* requests from React's zeroTrustApi directly to the real TCP devServer
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const target = rawUrl.startsWith('/') ? `${baseUrl}${rawUrl}` : rawUrl;
      return nativeFetch(target, init);
    }) as typeof fetch;

    render(React.createElement(App));

    // 1. Owner loads real seeded EN deck from Express BFF
    await waitFor(() => {
      expect(screen.getByText('AI Engineering')).toBeInTheDocument();
      expect(screen.getByText('Product Strategy')).toBeInTheDocument();
    });

    // 2. Switching to Friend proves tenant isolation in live UI
    fireEvent.click(screen.getByRole('button', { name: 'Friend' }));
    await waitFor(() => {
      expect(screen.getByText('你的字卡庫目前是空的')).toBeInTheDocument();
    });

    // 3. Switching to Stranger triggers real HTTP 403 and MUST stay on the allowlist block screen
    fireEvent.click(screen.getByRole('button', { name: 'Stranger (403)' }));
    await waitFor(() => {
      expect(screen.getByText('此帳號尚未加入授權白名單')).toBeInTheDocument();
      expect(screen.getByText('Zero-Trust 白名單保護')).toBeInTheDocument();
    });
  });
});
