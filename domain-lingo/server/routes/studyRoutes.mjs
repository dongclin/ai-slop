import express from 'express';
import { getQuotaStatus } from '../services/quota.mjs';
import {
  buildOwnerDocId,
  isSafeCardId,
  sanitizeCardInput,
  sanitizePreferencesInput,
  sanitizeReviewInput,
  toClientCard,
} from '../services/validators.mjs';

const BOOTSTRAP_QUERY_LIMIT = 2000;

function queryWithOptionalLimit(query, limitCount) {
  return typeof query?.limit === 'function' ? query.limit(limitCount) : query;
}

export function createStudyRoutes({ db, config }) {
  const router = express.Router();

  // GET /api/me -> Verify allowlist + return quota status
  router.get('/me', async (req, res) => {
    try {
      const quota = await getQuotaStatus(db, req.auth.uid, config);
      res.status(200).json({
        allowed: true,
        email: req.auth.email,
        quota,
      });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '讀取帳號狀態失敗。' });
    }
  });

  // GET /api/bootstrap -> Load caller's strictly isolated cards, reviews, bookmarks, preferences & quota
  router.get('/bootstrap', async (req, res) => {
    const uid = req.auth.uid;
    try {
      const [cardsSnap, reviewsSnap, bookmarksSnap, prefSnap, quota] = await Promise.all([
        queryWithOptionalLimit(
          db.collection('cards').where('ownerId', '==', uid),
          BOOTSTRAP_QUERY_LIMIT
        ).get(),
        queryWithOptionalLimit(
          db.collection('reviews').where('ownerId', '==', uid),
          BOOTSTRAP_QUERY_LIMIT
        ).get(),
        queryWithOptionalLimit(
          db.collection('vocabBookmarks').where('ownerId', '==', uid),
          BOOTSTRAP_QUERY_LIMIT
        ).get(),
        db.collection('userPreferences').doc(uid).get(),
        getQuotaStatus(db, uid, config),
      ]);

      const cards = cardsSnap.docs
        .map((d) => toClientCard(d.data()))
        .filter((c) => Boolean(c.id))
        .sort((a, b) => a.id.localeCompare(b.id));

      const reviews = reviewsSnap.docs
        .map((d) => d.data())
        .filter((r) => Boolean(r?.cardId))
        .map((r) => ({
          cardId: String(r.cardId),
          ownerId: uid,
          box: Number(r.box ?? 0),
          streak: Number(r.streak ?? 0),
          lapses: Number(r.lapses ?? 0),
          ...(typeof r.masteryWeight === 'number' ? { masteryWeight: r.masteryWeight } : {}),
          ...(Array.isArray(r.recentOutcomes) ? { recentOutcomes: r.recentOutcomes } : {}),
          nextReviewAt: Number(r.nextReviewAt ?? 0),
          lastReviewedAt: Number(r.lastReviewedAt ?? 0),
        }));

      const bookmarkedIds = bookmarksSnap.docs
        .map((d) => String(d.data()?.cardId ?? ''))
        .filter(Boolean);

      const prefData = prefSnap.exists ? prefSnap.data() : null;
      const preferences = prefData
        ? {
            ownerId: uid,
            displayMode: prefData.displayMode === 'detail' ? 'detail' : 'compact',
            speechRate: Number(prefData.speechRate ?? 1.0),
            spreadsheetId: String(prefData.spreadsheetId ?? ''),
            lastSyncedAt:
              typeof prefData.lastSyncedAt === 'number' && prefData.lastSyncedAt > 0
                ? prefData.lastSyncedAt
                : null,
          }
        : null;

      res.status(200).json({
        email: req.auth.email,
        cards,
        reviews,
        bookmarkedIds,
        preferences,
        quota,
      });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '讀取個人資料失敗。' });
    }
  });

  // POST /api/cards/upsert -> Batch upsert caller's own cards (max 100 per request)
  router.post('/cards/upsert', async (req, res) => {
    const uid = req.auth.uid;
    const rawCards = req.body?.cards;
    if (!Array.isArray(rawCards) || rawCards.length === 0) {
      res.status(400).json({ error: 'INVALID_CARDS', message: '請提供至少一張有效卡片。' });
      return;
    }
    if (rawCards.length > config.maxCardsPerUpsert) {
      res.status(400).json({
        error: 'BATCH_TOO_LARGE',
        message: `單次最多匯入 ${config.maxCardsPerUpsert} 張卡片。`,
      });
      return;
    }

    const nowMs = Date.now();
    const sanitizedDocs = [];
    try {
      for (const raw of rawCards) {
        sanitizedDocs.push(sanitizeCardInput(raw, uid, nowMs));
      }
    } catch {
      res.status(400).json({
        error: 'INVALID_CARD_SCHEMA',
        message: '卡片格式不符合安全規範或包含未允許欄位。',
      });
      return;
    }

    try {
      const batch = db.batch();
      for (const docData of sanitizedDocs) {
        const docId = buildOwnerDocId(uid, docData.cardId);
        batch.set(db.collection('cards').doc(docId), docData);
      }
      await batch.commit();

      res.status(200).json({
        count: sanitizedDocs.length,
        cards: sanitizedDocs.map(toClientCard),
      });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '儲存卡片失敗。' });
    }
  });

  // PUT /api/reviews/:cardId -> Upsert caller's review record
  router.put('/reviews/:cardId', async (req, res) => {
    const uid = req.auth.uid;
    const cardId = String(req.params.cardId || '').trim();
    if (!isSafeCardId(cardId)) {
      res.status(400).json({ error: 'INVALID_CARD_ID', message: '卡片 ID 格式不合法。' });
      return;
    }

    let docData;
    try {
      docData = sanitizeReviewInput(req.body, uid, cardId);
    } catch {
      res.status(400).json({ error: 'INVALID_REVIEW', message: '複習紀錄格式不合法。' });
      return;
    }

    try {
      const docId = buildOwnerDocId(uid, cardId);
      await db.collection('reviews').doc(docId).set(docData);
      res.status(200).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '儲存複習紀錄失敗。' });
    }
  });

  // DELETE /api/reviews/:cardId -> Delete caller's review record (for Undo)
  router.delete('/reviews/:cardId', async (req, res) => {
    const uid = req.auth.uid;
    const cardId = String(req.params.cardId || '').trim();
    if (!isSafeCardId(cardId)) {
      res.status(400).json({ error: 'INVALID_CARD_ID', message: '卡片 ID 格式不合法。' });
      return;
    }
    try {
      const docId = buildOwnerDocId(uid, cardId);
      await db.collection('reviews').doc(docId).delete();
      res.status(200).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '刪除複習紀錄失敗。' });
    }
  });

  // PUT /api/bookmarks/:cardId -> Star a card for caller
  router.put('/bookmarks/:cardId', async (req, res) => {
    const uid = req.auth.uid;
    const cardId = String(req.params.cardId || '').trim();
    if (!isSafeCardId(cardId)) {
      res.status(400).json({ error: 'INVALID_CARD_ID', message: '卡片 ID 格式不合法。' });
      return;
    }
    try {
      const docId = buildOwnerDocId(uid, cardId);
      await db.collection('vocabBookmarks').doc(docId).set({
        ownerId: uid,
        cardId,
        createdAt: Date.now(),
      });
      res.status(200).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '收藏單字失敗。' });
    }
  });

  // DELETE /api/bookmarks/:cardId -> Unstar a card for caller
  router.delete('/bookmarks/:cardId', async (req, res) => {
    const uid = req.auth.uid;
    const cardId = String(req.params.cardId || '').trim();
    if (!isSafeCardId(cardId)) {
      res.status(400).json({ error: 'INVALID_CARD_ID', message: '卡片 ID 格式不合法。' });
      return;
    }
    try {
      const docId = buildOwnerDocId(uid, cardId);
      await db.collection('vocabBookmarks').doc(docId).delete();
      res.status(200).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '取消收藏失敗。' });
    }
  });

  // PUT /api/preferences -> Save caller's preferences
  router.put('/preferences', async (req, res) => {
    const uid = req.auth.uid;
    let docData;
    try {
      docData = sanitizePreferencesInput(req.body, uid);
    } catch {
      res.status(400).json({ error: 'INVALID_PREFERENCES', message: '偏好設定格式不合法。' });
      return;
    }
    try {
      await db.collection('userPreferences').doc(uid).set(docData, { merge: true });
      res.status(200).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '儲存偏好設定失敗。' });
    }
  });

  return router;
}
