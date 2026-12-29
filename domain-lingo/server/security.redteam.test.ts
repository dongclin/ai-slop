import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createServerApp } from './app.mjs';
import { InMemoryFirestore } from './dev/inMemoryFirestore.mjs';
import { loadServerConfig } from './services/config.mjs';

const VALID_TOKENS: Record<
  string,
  { uid: string; email: string; email_verified: boolean; firebase: { sign_in_provider: string } }
> = {
  'tok-owner': {
    uid: 'uid_owner',
    email: 'Owner@Example.Test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
  'tok-friend': {
    uid: 'uid_friend',
    email: 'friend@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
  'tok-stranger': {
    uid: 'uid_stranger',
    email: 'attacker@evil.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
  },
  'tok-unverified': {
    uid: 'uid_unverified',
    email: 'owner@example.test',
    email_verified: false,
    firebase: { sign_in_provider: 'google.com' },
  },
  'tok-password': {
    uid: 'uid_pw',
    email: 'owner@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
  },
};

describe('Zero-Trust Red-Team Attack Suite', () => {
  let db: InMemoryFirestore;
  let auditMock: ReturnType<typeof vi.fn>;
  let app: ReturnType<typeof createServerApp>;

  beforeEach(() => {
    db = new InMemoryFirestore();
    auditMock = vi.fn();

    app = createServerApp({
      db,
      verifyIdToken: async (token: string) => {
        const payload = VALID_TOKENS[token];
        if (!payload) throw new Error('REVOKED_OR_INVALID');
        return payload;
      },
      distDir: undefined,
      config: loadServerConfig({
        ALLOWLIST_EMAILS: 'owner@example.test,friend@example.test',
      }),
      auditLog: auditMock,
      disableRateLimit: true,
    });
  });

  it('1. Blocks Auth & Allowlist bypass attacks (missing, revoked, unverified, non-Google, non-allowlisted)', async () => {
    await request(app).get('/api/me').expect(401);
    await request(app).get('/api/me').set('Authorization', 'Bearer revoked-token').expect(401);
    await request(app).get('/api/me').set('Authorization', 'Bearer tok-unverified').expect(403);
    await request(app).get('/api/me').set('Authorization', 'Bearer tok-password').expect(403);
    await request(app).get('/api/me').set('Authorization', 'Bearer tok-stranger').expect(403);

    // Case-insensitive normalized allowlist succeeds for owner & friend
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer tok-owner').expect(200);
    expect(res.body.allowed).toBe(true);
    expect(res.body.email).toBe('owner@example.test');

    await request(app).get('/api/me').set('Authorization', 'Bearer tok-friend').expect(200);
  });

  it('2. Blocks Multi-Tenant IDOR, ownerId injection, path traversal cardIds, and oversized batch upserts', async () => {
    // Injecting ownerId in card body -> rejected 400 (unknown/disallowed field)
    await request(app)
      .post('/api/cards/upsert')
      .set('Authorization', 'Bearer tok-friend')
      .send({
        cards: [
          {
            id: 'card-1',
            ownerId: 'uid_owner',
            topic: 'AI',
            scenarioZh: '情境',
            clozeEn: 'Test ____',
            answerPhrase: 'ok',
            fullSentenceEn: 'Test ok',
          },
        ],
      })
      .expect(400);

    // Path traversal cardIds -> rejected 400
    for (const badId of ['../ingestMonthly', 'a/b', 'uid_owner__card', 'x'.repeat(101)]) {
      await request(app)
        .post('/api/cards/upsert')
        .set('Authorization', 'Bearer tok-friend')
        .send({
          cards: [
            {
              id: badId,
              topic: 'AI',
              scenarioZh: '情境',
              clozeEn: 'Test ____',
              answerPhrase: 'ok',
              fullSentenceEn: 'Test ok',
            },
          ],
        })
        .expect(400);
    }

    // >100 cards batch -> rejected 400
    const tooMany = Array.from({ length: 101 }, (_, i) => ({
      id: `c-${i}`,
      topic: 'AI',
      scenarioZh: '情境',
      clozeEn: 'Test ____',
      answerPhrase: 'ok',
      fullSentenceEn: 'Test ok',
    }));
    await request(app)
      .post('/api/cards/upsert')
      .set('Authorization', 'Bearer tok-owner')
      .send({ cards: tooMany })
      .expect(400);

    // Owner writes a private card; Friend MUST see zero of Owner's cards
    await request(app)
      .post('/api/cards/upsert')
      .set('Authorization', 'Bearer tok-owner')
      .send({
        cards: [
          {
            id: 'owner-secret-01',
            topic: 'AI',
            scenarioZh: '屋主專屬卡片',
            clozeEn: 'Owner ____',
            answerPhrase: 'card',
            fullSentenceEn: 'Owner card',
          },
        ],
      })
      .expect(200);

    const friendBoot = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-friend')
      .expect(200);
    expect(friendBoot.body.cards).toEqual([]);
  });

  it('3. Verifies Zero-Trust firestore.rules deny-all, API no-store cache headers, 64kb body ceiling, no foreign CORS, and removed Vertex ingest route', async () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rules).toContain('allow read, write: if false;');
    expect(rules).not.toMatch(/allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+(true|isAuthenticated|isOwner)/);

    const res = await request(app)
      .get('/api/me')
      .set('Origin', 'https://evil-site.example')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);

    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();

    // Removed backend Vertex AI route must return 404
    await request(app)
      .post('/api/ingest/youtube')
      .set('Authorization', 'Bearer tok-owner')
      .send({ youtubeUrl: 'https://youtu.be/oUxt3qG3QvE' })
      .expect(404);

    // >64kb JSON body -> 413
    await request(app)
      .post('/api/cards/upsert')
      .set('Authorization', 'Bearer tok-owner')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ padding: 'x'.repeat(70_000) }))
      .expect(413);
  });

  it('4. Preserves language="ja" in card data model, source archive (keeps reviews & bookmarks), and tenant-isolated source delete', async () => {
    const cardId = 'ja-compat-01';
    const sourceTitle = 'Demo JA';

    const jaRes = await request(app)
      .post('/api/cards/upsert')
      .set('Authorization', 'Bearer tok-owner')
      .send({
        cards: [
          {
            id: cardId,
            topic: '商務日文',
            language: 'ja',
            sourceTitle,
            sourceUrl: 'https://youtu.be/oUxt3qG3QvE?t=45',
            timestamp: '00:45',
            scenarioZh: '會議中委婉表達需要先確認',
            clozeEn: '一度社内で____いただけますでしょうか。',
            answerPhrase: '確認させて',
            fullSentenceEn: '一度社内で確認させていただけますでしょうか。',
            plainEn: 'かくにんさせて｜確認してもいいですか',
            nuanceZh: '商務敬語常見說法。',
            cardType: 'frame',
          },
        ],
      })
      .expect(200);

    expect(jaRes.body.cards[0].language).toBe('ja');

    // Owner stars & reviews the card
    await request(app)
      .put(`/api/bookmarks/${cardId}`)
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    await request(app)
      .put(`/api/reviews/${cardId}`)
      .set('Authorization', 'Bearer tok-owner')
      .send({
        box: 2,
        streak: 2,
        lapses: 0,
        fsrsStability: 13.8345,
        fsrsDifficulty: 12.5,
        fsrsState: 2,
        nextReviewAt: Date.now() + 10_000,
        lastReviewedAt: Date.now(),
      })
      .expect(200);

    // Friend tries to delete Owner's source -> affects 0 cards!
    const friendDel = await request(app)
      .post('/api/sources/delete')
      .set('Authorization', 'Bearer tok-friend')
      .send({ sourceTitle })
      .expect(200);
    expect(friendDel.body.deletedCards).toBe(0);

    // Owner archives source -> status becomes archived, review & bookmark remain intact
    await request(app)
      .post('/api/sources/archive')
      .set('Authorization', 'Bearer tok-owner')
      .send({ sourceTitle, archived: true })
      .expect(200);

    const afterArchive = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(afterArchive.body.cards[0].status).toBe('archived');
    expect(afterArchive.body.bookmarkedIds).toContain(cardId);
    expect(afterArchive.body.reviews).toHaveLength(1);
    expect(afterArchive.body.reviews[0]).toMatchObject({
      fsrsStability: 13.8345,
      fsrsDifficulty: 10,
      fsrsState: 2,
    });

    // Owner deletes source -> card, review, and bookmark are all removed
    const ownerDel = await request(app)
      .post('/api/sources/delete')
      .set('Authorization', 'Bearer tok-owner')
      .send({ sourceTitle })
      .expect(200);
    expect(ownerDel.body.deletedCards).toBe(1);

    const afterDelete = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(afterDelete.body.cards).toEqual([]);
    expect(afterDelete.body.bookmarkedIds).toEqual([]);
    expect(afterDelete.body.reviews).toEqual([]);
  });

  // Guards /api/preferences + /api/bootstrap: true partial merge without clobbering, ownerId spoofing & unknown-key stripping, type-confusion rejection, and tenant isolation.
  it('5. Hardens /api/preferences against spoofing, type confusion, partial-merge clobbering, and tenant leaks', async () => {
    // 1. Type confusion / empty valid fields -> rejected 400
    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({ onboardingSeen: 'true', isAdmin: true })
      .expect(400);

    // 2. Save displayMode + speechRate with spoofed ownerId and unknown field
    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({
        ownerId: 'uid_friend',
        displayMode: 'detail',
        speechRate: 0.85,
        isAdmin: true,
      })
      .expect(200);

    // 3. Partial { onboardingSeen: true } update must NOT clobber displayMode/speechRate
    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({ onboardingSeen: true })
      .expect(200);

    // 4. Subsequent partial update omitting onboardingSeen must NOT wipe onboardingSeen
    await request(app)
      .put('/api/preferences')
      .set('Authorization', 'Bearer tok-owner')
      .send({ displayMode: 'compact' })
      .expect(200);

    const ownerBoot = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-owner')
      .expect(200);
    expect(ownerBoot.body.preferences).toEqual({
      ownerId: 'uid_owner',
      displayMode: 'compact',
      speechRate: 0.85,
      onboardingSeen: true,
    });

    // Friend's doc was never touched by Owner's spoofed ownerId
    const friendBoot = await request(app)
      .get('/api/bootstrap')
      .set('Authorization', 'Bearer tok-friend')
      .expect(200);
    expect(friendBoot.body.preferences).toBeNull();
  });
});
