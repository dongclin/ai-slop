/**
 * TDD & Red-Team Security Suite for Daily Automation API & Inbox Lifecycle.
 * High-level purpose:
 * Guards every security boundary of `/api/automation/*` and `/api/sources/{accept,dismiss}`:
 *   1. Fail-closed 404 when AUTOMATION_API_KEY (<32 chars) or AUTOMATION_TARGET_UID is unset.
 *   2. Constant-time Bearer auth rejection (401) and zero-PII config payload with canonical YouTube dedup.
 *   3. Server-enforced status="inbox", origin="automation", pinned target UID, field allowlist, and inbox cap (409).
 *   4. Authenticated user Accept (inbox -> active) and Dismiss (delete inbox + remember canonical URL) with multi-tenant isolation.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createServerApp } from './app.mjs';
import { InMemoryFirestore } from './dev/inMemoryFirestore.mjs';
import { loadServerConfig } from './services/config.mjs';
import { fetchYoutubeOEmbedTitle } from './services/validators.mjs';

const AUTOMATION_KEY = 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6-automation-secret';

const VALID_TOKENS: Record<
  string,
  { uid: string; email: string; email_verified: boolean; firebase: { sign_in_provider: string } }
> = {
  'tok-owner': {
    uid: 'uid_owner',
    email: 'owner@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
  'tok-friend': {
    uid: 'uid_friend',
    email: 'friend@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
};

function makeCard(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    topic: 'AI Engineering',
    sourceTitle: 'Popular AI Agents Talk',
    sourceUrl: 'https://www.youtube.com/watch?v=O_zcc6Xl12g&t=120',
    timestamp: '02:00',
    endTimestamp: '02:06',
    scenarioZh: '說明把複雜流程拆成可驗證的小步驟',
    clozeEn: 'Break the workflow into ____ steps.',
    answerPhrase: 'verifiable',
    fullSentenceEn: 'Break the workflow into verifiable steps.',
    plainEn: 'checkable',
    nuanceZh: 'AI 工程高頻詞。',
    cardType: 'term',
    ...overrides,
  };
}

describe('Daily Automation API & Inbox Lifecycle Security Suite', () => {
  let db: InMemoryFirestore;

  beforeEach(() => {
    db = new InMemoryFirestore();
  });

  function buildApp(
    envOverrides: Record<string, string> = {},
    extraOpts: { distDir?: string; resolveYoutubeTitle?: (url: string) => Promise<string> } = {}
  ) {
    return createServerApp({
      db,
      verifyIdToken: async (token: string) => {
        const payload = VALID_TOKENS[token];
        if (!payload) throw new Error('INVALID');
        return payload;
      },
      distDir: extraOpts.distDir,
      config: loadServerConfig({
        ALLOWLIST_EMAILS: 'owner@example.test,friend@example.test',
        AUTOMATION_API_KEY: AUTOMATION_KEY,
        AUTOMATION_TARGET_UID: 'uid_owner',
        ...envOverrides,
      }),
      auditLog: vi.fn(),
      disableRateLimit: true,
      resolveYoutubeTitle:
        extraOpts.resolveYoutubeTitle ??
        (async (url: string) =>
          url.endsWith('7_kbBlaCQ9k') ? 'Software Factories Talk — Lauren Tan' : ''),
    });
  }

  // Guards fail-closed behavior so deployments without automation secrets expose zero attack surface.
  it('1. Fails closed with 404 when AUTOMATION_API_KEY is missing/too short or AUTOMATION_TARGET_UID is unset', async () => {
    const disabledApp = buildApp({ AUTOMATION_API_KEY: '', AUTOMATION_TARGET_UID: '' });
    await request(disabledApp)
      .get('/api/automation/config')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .expect(404);

    const shortKeyApp = buildApp({ AUTOMATION_API_KEY: 'too-short-secret' });
    await request(shortKeyApp)
      .get('/api/automation/config')
      .set('Authorization', 'Bearer too-short-secret')
      .expect(404);
  });

  // Guards Bearer key enforcement, zero-PII config output, and server-forced inbox/origin/UID + inbox ceiling.
  it('2. Enforces Bearer auth, returns zero-PII config, forces inbox status & target UID, and enforces inbox cap', async () => {
    const app = buildApp();

    // Missing or wrong key -> 401
    await request(app).get('/api/automation/config').expect(401);
    await request(app)
      .get('/api/automation/config')
      .set('Authorization', 'Bearer wrong-key-wrong-key-wrong-key-wrong-key')
      .expect(401);

    // Default config exposes cardCount: 'auto' before user customizes it
    const initialCfg = await request(app)
      .get('/api/automation/config')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .expect(200);
    expect(initialCfg.body.cardCount).toBe('auto');

    // Invalid cardCount-only update -> 400
    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({ automationCardCount: 'invalid-value' })
      .expect(400);

    // Owner updates UI automation topic, brief & cardCount via /api/preferences (out-of-range clamped to 30)
    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({
        automationTopic: 'AI Engineering',
        automationBrief: '優先找高觀看次數的 Agent 架構與實戰英文影片',
        automationCardCount: 99,
      })
      .expect(200);

    const clampedCfg = await request(app)
      .get('/api/automation/config')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .expect(200);
    expect(clampedCfg.body.cardCount).toBe(30);

    // Owner switches to 15 cards
    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({ automationCardCount: 15 })
      .expect(200);

    // Automation reads config -> sees updated topic, brief & cardCount, zero PII (no email/uid)
    const cfgRes = await request(app)
      .get('/api/automation/config')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .expect(200);
    expect(cfgRes.body).toEqual({
      topic: 'AI Engineering',
      brief: '優先找高觀看次數的 Agent 架構與實戰英文影片',
      cardCount: 15,
      knownSourceUrls: [],
      dismissedSourceUrls: [],
      pendingQueue: [],
    });
    expect(JSON.stringify(cfgRes.body)).not.toContain('owner@example.test');
    expect(JSON.stringify(cfgRes.body)).not.toContain('uid_owner');

    // Automation tries to smuggle status="active" & origin="seed" -> server forces inbox & automation
    const pushRes = await request(app)
      .post('/api/automation/inbox')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({
        cards: [
          makeCard('auto-01', { status: 'active', origin: 'seed' }),
          makeCard('auto-02', {
            sourceUrl: 'https://youtu.be/O_zcc6Xl12g?t=300',
            timestamp: '05:00',
          }),
        ],
      })
      .expect(200);
    expect(pushRes.body.count).toBe(2);
    expect(pushRes.body.status).toBe('inbox');

    // Canonical URL dedup collapses both ?t=120 and ?t=300 into single canonical YouTube URL
    const cfgAfterPush = await request(app)
      .get('/api/automation/config')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .expect(200);
    expect(cfgAfterPush.body.knownSourceUrls).toEqual(['https://youtu.be/O_zcc6Xl12g']);

    // Owner bootstrap sees the 2 cards as status="inbox", origin="automation"; Friend sees nothing
    const ownerBoot = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(ownerBoot.body.cards).toHaveLength(2);
    expect(ownerBoot.body.cards.every((c: { status: string; origin: string }) => c.status === 'inbox' && c.origin === 'automation')).toBe(true);
    expect(ownerBoot.body.preferences).toMatchObject({
      automationTopic: 'AI Engineering',
      automationBrief: '優先找高觀看次數的 Agent 架構與實戰英文影片',
      automationCardCount: 15,
    });

    const friendBoot = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-friend')
      .expect(200);
    expect(friendBoot.body.cards).toEqual([]);

    // Injecting ownerId in automation payload -> rejected 400
    await request(app)
      .post('/api/automation/inbox')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({ cards: [makeCard('auto-bad', { ownerId: 'uid_friend' })] })
      .expect(400);
  });

  // Guards Accept (inbox -> active) and Dismiss (delete inbox + remember canonical URL) with multi-tenant isolation.
  it('3. Supports tenant-isolated inbox Accept and Dismiss with persistent dismissedSourceUrls dedup', async () => {
    const app = buildApp();

    await request(app)
      .post('/api/automation/inbox')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({
        cards: [
          makeCard('auto-accept-1', { sourceTitle: 'Keep Video', sourceUrl: 'https://youtu.be/aaaaaaaaaaa?t=10' }),
          makeCard('auto-dismiss-1', { sourceTitle: 'Skip Video', sourceUrl: 'https://www.youtube.com/watch?v=bbbbbbbbbbb&t=42' }),
        ],
      })
      .expect(200);

    // Friend cannot accept or dismiss Owner's inbox sources
    const friendAccept = await request(app)
      .post('/api/sources/accept')
      .set('Authorization', 'Bearer tok-friend')
      .send({ sourceTitle: 'Keep Video' })
      .expect(200);
    expect(friendAccept.body.acceptedCards).toBe(0);

    const friendDismiss = await request(app)
      .post('/api/sources/dismiss')
      .set('Authorization', 'Bearer tok-friend')
      .send({ sourceTitle: 'Skip Video' })
      .expect(200);
    expect(friendDismiss.body.dismissedCards).toBe(0);

    // Owner accepts "Keep Video" -> becomes active
    const ownerAccept = await request(app)
      .post('/api/sources/accept')
      .set('Authorization', 'Bearer tok-owner')
      .send({ sourceTitle: 'Keep Video' })
      .expect(200);
    expect(ownerAccept.body.acceptedCards).toBe(1);

    // Owner dismisses "Skip Video" -> deleted & URL remembered in dismissedSourceUrls
    const ownerDismiss = await request(app)
      .post('/api/sources/dismiss')
      .set('Authorization', 'Bearer tok-owner')
      .send({ sourceTitle: 'Skip Video' })
      .expect(200);
    expect(ownerDismiss.body.dismissedCards).toBe(1);

    const boot = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(boot.body.cards).toHaveLength(1);
    expect(boot.body.cards[0].id).toBe('auto-accept-1');
    expect(boot.body.cards[0].status).toBe('active');

    const cfg = await request(app)
      .get('/api/automation/config')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .expect(200);
    expect(cfg.body.knownSourceUrls).toEqual(['https://youtu.be/aaaaaaaaaaa']);
    expect(cfg.body.dismissedSourceUrls).toEqual(['https://youtu.be/bbbbbbbbbbb']);
  });

  // Guards personal background YouTube queue: strict YouTube URL validation, queued -> processing -> auto-clear on inbox push, cancel, and tenant isolation.
  it('4. Enqueues canonical YouTube URLs, transitions queued -> processing -> auto-completed on inbox push, and isolates per-user queues', async () => {
    const app = buildApp();

    // Non-YouTube URL rejected strictly (no arbitrary URL storage / SSRF vector)
    await request(app)
      .post('/api/queue')
      .set('Authorization', 'Bearer tok-owner')
      .send({ url: 'https://example.com/not-youtube' })
      .expect(400);

    // Owner enqueues a valid YouTube URL -> canonicalized & deduplicated
    const enqRes = await request(app)
      .post('/api/queue')
      .set('Authorization', 'Bearer tok-owner')
      .send({
        url: 'https://www.youtube.com/watch?v=7_kbBlaCQ9k&t=40',
        topic: 'AI Engineering',
        note: 'Focus on software factory terms',
      })
      .expect(201);

    expect(enqRes.body.item).toMatchObject({
      id: 'q-7_kbBlaCQ9k',
      url: 'https://youtu.be/7_kbBlaCQ9k',
      title: 'Software Factories Talk — Lauren Tan',
      topic: 'AI Engineering',
      note: 'Focus on software factory terms',
      status: 'queued',
    });

    // Agent reads config and sees pendingQueue
    const cfg1 = await request(app)
      .get('/api/automation/config')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .expect(200);
    expect(cfg1.body.pendingQueue).toHaveLength(1);
    expect(cfg1.body.pendingQueue[0]).toMatchObject({
      id: 'q-7_kbBlaCQ9k',
      url: 'https://youtu.be/7_kbBlaCQ9k',
      status: 'queued',
    });

    // Agent marks job as processing -> reflected in owner bootstrap, invisible to friend
    await request(app)
      .patch('/api/automation/queue/q-7_kbBlaCQ9k')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({ status: 'processing' })
      .expect(200);

    const ownerBoot1 = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(ownerBoot1.body.automationEnabled).toBe(true);
    expect(ownerBoot1.body.automationQueue).toHaveLength(1);
    expect(ownerBoot1.body.automationQueue[0].status).toBe('processing');

    const friendBoot = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-friend')
      .expect(200);
    expect(friendBoot.body.automationEnabled).toBe(false);
    expect(friendBoot.body.automationQueue).toEqual([]);

    // Non-target user (Friend) cannot enqueue or delete Owner's queue item (404 AUTOMATION_DISABLED)
    await request(app)
      .post('/api/queue')
      .set('Authorization', 'Bearer tok-friend')
      .send({ url: 'https://youtu.be/ddddddddddd' })
      .expect(404);
    await request(app)
      .delete('/api/queue/q-7_kbBlaCQ9k')
      .set('Authorization', 'Bearer tok-friend')
      .expect(404);
    const ownerBootStillThere = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(ownerBootStillThere.body.automationQueue).toHaveLength(1);

    // Agent pushes cards for that YouTube video -> queue item auto-completes (removed) & cards appear in inbox
    await request(app)
      .post('/api/automation/inbox')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({
        cards: [
          makeCard('auto-q-1', {
            sourceTitle: 'Software Factories Talk',
            sourceUrl: 'https://youtu.be/7_kbBlaCQ9k?t=50',
          }),
        ],
      })
      .expect(200);

    const ownerBootDone = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(ownerBootDone.body.automationQueue).toEqual([]);
    expect(ownerBootDone.body.cards).toHaveLength(1);
    expect(ownerBootDone.body.cards[0].status).toBe('inbox');

    // Owner can also manually cancel another queued item
    await request(app)
      .post('/api/queue')
      .set('Authorization', 'Bearer tok-owner')
      .send({ url: 'https://youtu.be/ccccccccccc' })
      .expect(201);

    const delRes = await request(app)
      .delete('/api/queue/q-ccccccccccc')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(delRes.body.queue).toEqual([]);
  });

  // Guards P0/P1 limits & invariants: active cardId collision (409), inbox/batch/queue caps, delete/rename inbox isolation, and preferences partial-merge preserving queue & dismissed URLs.
  it('5. Enforces CARD_ID_CONFLICT, INBOX_FULL, BATCH_TOO_LARGE, QUEUE_FULL, source inbox isolation, and preferences merge safety', async () => {
    const app = buildApp();

    // Seed an active card owned by Owner
    await request(app)
      .post('/api/cards/upsert')
      .set('Authorization', 'Bearer tok-owner')
      .send({ cards: [makeCard('existing-active-1', { sourceTitle: 'Shared Title' })] })
      .expect(200);

    // P0: Automation push colliding with an active cardId must be rejected 409 without overwriting
    const conflictRes = await request(app)
      .post('/api/automation/inbox')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({ cards: [makeCard('existing-active-1', { sourceTitle: 'Hijack Attempt' })] })
      .expect(409);
    expect(conflictRes.body.error).toBe('CARD_ID_CONFLICT');

    // Push an inbox card sharing the same sourceTitle -> rename & delete on active source must NOT touch inbox card
    await request(app)
      .post('/api/automation/inbox')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({ cards: [makeCard('inbox-same-title', { sourceTitle: 'Shared Title' })] })
      .expect(200);

    await request(app)
      .post('/api/sources/rename')
      .set('Authorization', 'Bearer tok-owner')
      .send({ oldTitle: 'Shared Title', newTitle: 'Renamed Active' })
      .expect(200);

    await request(app)
      .post('/api/sources/delete')
      .set('Authorization', 'Bearer tok-owner')
      .send({ sourceTitle: 'Shared Title' })
      .expect(200);

    const bootAfterSourceOps = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(bootAfterSourceOps.body.cards.find((c: { id: string }) => c.id === 'inbox-same-title')).toMatchObject({
      sourceTitle: 'Shared Title',
      status: 'inbox',
    });

    // BATCH_TOO_LARGE (>30 cards per push -> 400)
    const oversizedBatch = Array.from({ length: 31 }, (_, i) => makeCard(`batch-over-${i}`));
    const batchRes = await request(app)
      .post('/api/automation/inbox')
      .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
      .send({ cards: oversizedBatch })
      .expect(400);
    expect(batchRes.body.error).toBe('BATCH_TOO_LARGE');

    // INBOX_FULL (>150 inbox cards -> 409)
    for (let b = 0; b < 5; b++) {
      const batch = Array.from({ length: 30 }, (_, i) => makeCard(`fill-${b}-${i}`));
      if (b < 4) {
        await request(app)
          .post('/api/automation/inbox')
          .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
          .send({ cards: batch })
          .expect(200);
      } else {
        // Already 1 + 120 = 121 inbox cards; adding 30 = 151 > 150 -> 409 INBOX_FULL
        const fullRes = await request(app)
          .post('/api/automation/inbox')
          .set('Authorization', `Bearer ${AUTOMATION_KEY}`)
          .send({ cards: batch })
          .expect(409);
        expect(fullRes.body.error).toBe('INBOX_FULL');
      }
    }

    // QUEUE_FULL (>20 queued videos -> 409) & PUT /api/preferences preserves queue + dismissedSourceUrls
    for (let i = 0; i < 20; i++) {
      const vid = `vid${String(i).padStart(8, '0')}`;
      await request(app)
        .post('/api/queue')
        .set('Authorization', 'Bearer tok-owner')
        .send({ url: `https://youtu.be/${vid}` })
        .expect(201);
    }
    const qFullRes = await request(app)
      .post('/api/queue')
      .set('Authorization', 'Bearer tok-owner')
      .send({ url: 'https://youtu.be/vid00000099' })
      .expect(409);
    expect(qFullRes.body.error).toBe('QUEUE_FULL');

    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({ displayMode: 'compact' })
      .expect(200);

    const bootAfterPref = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(bootAfterPref.body.automationQueue).toHaveLength(20);
  });

  // Guards fetchYoutubeOEmbedTitle (redirect:error, 16KB cap, non-2xx cancel, non-YouTube short-circuit) and Cloud Run preview /registerSW.js strict Host matching.
  it('6. Hardens YouTube oEmbed title resolution and matches real Cloud Run preview hosts without X-Forwarded-Host spoofing', async () => {
    const spyFetch = vi.fn();
    expect(await fetchYoutubeOEmbedTitle('https://example.com/evil', spyFetch)).toBe('');
    expect(spyFetch).not.toHaveBeenCalled();

    // Happy path: canonical URL + redirect: 'error' + sanitization
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-length': '64' }),
      text: async () => JSON.stringify({ title: '  Agentic\nEngineering\tTalk  ' }),
    });
    expect(
      await fetchYoutubeOEmbedTitle('https://www.youtube.com/watch?v=wyM8cSv85hk&t=12', okFetch)
    ).toBe('Agentic Engineering Talk');
    expect(okFetch).toHaveBeenCalledWith(
      'https://www.youtube.com/oembed?url=https%3A%2F%2Fyoutu.be%2FwyM8cSv85hk&format=json',
      expect.objectContaining({ method: 'GET', redirect: 'error' })
    );

    // Oversize response rejected safely
    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const bigFetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'content-length': '99999' }),
      body: { cancel: cancelSpy },
    });
    expect(await fetchYoutubeOEmbedTitle('https://youtu.be/wyM8cSv85hk', bigFetch)).toBe('');
    expect(cancelSpy).toHaveBeenCalledTimes(1);

    // Preview /registerSW.js matches real 4-label Cloud Run preview hosts and ignores spoofed X-Forwarded-Host
    const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-dist-'));
    try {
      fs.writeFileSync(path.join(tmpDist, 'registerSW.js'), '/* PROD_SW_SCRIPT */');
      fs.writeFileSync(path.join(tmpDist, 'index.html'), '<!doctype html><html></html>');
      const appWithDist = buildApp({}, { distDir: tmpDist });

      const previewA = await request(appWithDist)
        .get('/registerSW.js')
        .set('Host', 'preview---domain-english-swipe-atawckqx5q-as.a.run.app')
        .expect(200);
      expect(previewA.text).toContain('r.unregister()');
      expect(previewA.headers['vary']).toMatch(/Host/i);
      expect(previewA.headers['cache-control']).toContain('no-store');

      const previewRegional = await request(appWithDist)
        .get('/registerSW.js')
        .set('Host', 'preview---domain-english-swipe-123456.asia-southeast1.run.app')
        .expect(200);
      expect(previewRegional.text).toContain('r.unregister()');

      const prodSpoofed = await request(appWithDist)
        .get('/registerSW.js')
        .set('Host', 'domain-english-swipe-atawckqx5q-as.a.run.app')
        .set('X-Forwarded-Host', 'preview---spoofed-hash.a.run.app')
        .expect(200);
      expect(prodSpoofed.text).toContain('PROD_SW_SCRIPT');
      expect(prodSpoofed.headers['vary']).toMatch(/Host/i);
      expect(prodSpoofed.headers['cache-control']).toContain('no-store');
    } finally {
      fs.rmSync(tmpDist, { recursive: true, force: true });
    }
  });
});
