import express from 'express';
import { isAutomationConfigured } from '../services/config.mjs';
import {
  buildOwnerDocId,
  fetchYoutubeOEmbedTitle,
  isSafeCardId,
  MAX_AUTOMATION_QUEUE_ITEMS,
  normalizeAutomationCardCount,
  sanitizeAutomationQueue,
  sanitizeCardInput,
  sanitizePreferencesInput,
  sanitizeQueueItemInput,
  sanitizeReviewInput,
  toClientCard,
} from '../services/validators.mjs';

const BOOTSTRAP_QUERY_LIMIT = 2000;

function isAutomationEnabledForUid(config, uid) {
  return isAutomationConfigured(config) && String(config?.automationTargetUid ?? '') === uid;
}

function queryWithOptionalLimit(query, limitCount) {
  return typeof query?.limit === 'function' ? query.limit(limitCount) : query;
}

export function createStudyRoutes({
  db,
  config,
  resolveYoutubeTitle = fetchYoutubeOEmbedTitle,
}) {
  const router = express.Router();

  // GET /api/me -> Verify allowlist status
  router.get('/me', async (req, res) => {
    res.status(200).json({
      allowed: true,
      email: req.auth.email,
    });
  });

  // GET /api/bootstrap -> Load caller's strictly isolated cards, reviews, bookmarks & preferences
  router.get('/bootstrap', async (req, res) => {
    const uid = req.auth.uid;
    try {
      const [cardsSnap, reviewsSnap, bookmarksSnap, prefSnap] = await Promise.all([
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
          ...(typeof r.fsrsStability === 'number' ? { fsrsStability: r.fsrsStability } : {}),
          ...(typeof r.fsrsDifficulty === 'number' ? { fsrsDifficulty: r.fsrsDifficulty } : {}),
          ...(typeof r.fsrsState === 'number' ? { fsrsState: r.fsrsState } : {}),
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
            displayMode: prefData.displayMode === 'compact' ? 'compact' : 'detail',
            speechRate: Number(prefData.speechRate ?? 1.0),
            ...(typeof prefData.onboardingSeen === 'boolean'
              ? { onboardingSeen: prefData.onboardingSeen }
              : {}),
            ...(typeof prefData.automationTopic === 'string' && prefData.automationTopic.trim()
              ? { automationTopic: prefData.automationTopic.trim() }
              : {}),
            ...(typeof prefData.automationBrief === 'string'
              ? { automationBrief: prefData.automationBrief.trim() }
              : {}),
            ...(prefData.automationCardCount !== undefined
              ? { automationCardCount: normalizeAutomationCardCount(prefData.automationCardCount) }
              : {}),
          }
        : null;

      const automationEnabled = isAutomationEnabledForUid(config, uid);
      const automationQueue = automationEnabled
        ? sanitizeAutomationQueue(prefData?.automationQueue).sort(
            (a, b) => b.createdAt - a.createdAt
          )
        : [];

      res.status(200).json({
        email: req.auth.email,
        cards,
        reviews,
        bookmarkedIds,
        preferences,
        automationEnabled,
        automationQueue,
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

  // POST /api/queue -> Enqueue a canonical YouTube URL for personal background Agent processing
  router.post('/queue', async (req, res) => {
    const uid = req.auth.uid;
    if (!isAutomationEnabledForUid(config, uid)) {
      res.status(404).json({
        error: 'AUTOMATION_DISABLED',
        message: '此帳號尚未啟用背景自動化排程。',
      });
      return;
    }
    let initialCandidate;
    try {
      initialCandidate = sanitizeQueueItemInput(req.body, '', Date.now());
    } catch {
      res.status(400).json({
        error: 'INVALID_YOUTUBE_URL',
        message: '請貼上有效的 YouTube 影片連結（youtube.com 或 youtu.be）。',
      });
      return;
    }

    // Resolve official YouTube oEmbed title OUTSIDE the Firestore transaction (best-effort, 2.5s timeout)
    const resolvedTitle =
      initialCandidate.title ||
      (await Promise.resolve(resolveYoutubeTitle(initialCandidate.url)).catch(() => ''));

    try {
      const prefRef = db.collection('userPreferences').doc(uid);
      const outcome = await db.runTransaction(async (tx) => {
        const txNowMs = Date.now();
        const snap = await tx.get(prefRef);
        const prefData = snap.exists ? snap.data() : null;
        const fallbackTopic =
          typeof prefData?.automationTopic === 'string' && prefData.automationTopic.trim()
            ? prefData.automationTopic.trim()
            : 'AI Engineering';
        const candidate = sanitizeQueueItemInput(
          {
            ...req.body,
            ...(resolvedTitle ? { title: resolvedTitle } : {}),
          },
          fallbackTopic,
          txNowMs
        );
        const existing = sanitizeAutomationQueue(prefData?.automationQueue);

        const idx = existing.findIndex((item) => item.id === candidate.id);
        let nextQueue;
        let savedItem;
        if (idx !== -1) {
          const prev = existing[idx];
          const mergedTitle = candidate.title || prev.title;
          savedItem =
            prev.status === 'processing'
              ? { ...prev, ...(mergedTitle ? { title: mergedTitle } : {}) }
              : {
                  ...prev,
                  ...(mergedTitle ? { title: mergedTitle } : {}),
                  topic: candidate.topic,
                  ...(candidate.note ? { note: candidate.note } : {}),
                  status: 'queued',
                  updatedAt: txNowMs,
                };
          if (savedItem.status !== 'failed') delete savedItem.errorMessage;
          nextQueue = [...existing];
          nextQueue[idx] = savedItem;
        } else {
          if (existing.length >= MAX_AUTOMATION_QUEUE_ITEMS) {
            return { error: 'QUEUE_FULL' };
          }
          savedItem = candidate;
          nextQueue = [candidate, ...existing];
        }

        tx.set(prefRef, { ownerId: uid, automationQueue: nextQueue }, { merge: true });
        return { item: savedItem, queue: nextQueue };
      });

      if (outcome.error === 'QUEUE_FULL') {
        res.status(409).json({
          error: 'QUEUE_FULL',
          message: `待處理佇列已達上限（最多 ${MAX_AUTOMATION_QUEUE_ITEMS} 部影片）。`,
        });
        return;
      }

      res.status(201).json({ item: outcome.item, queue: outcome.queue });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '排入待處理佇列失敗。' });
    }
  });

  // DELETE /api/queue/:id -> Cancel or dismiss a personal queued item (including stuck processing items)
  router.delete('/queue/:id', async (req, res) => {
    const uid = req.auth.uid;
    if (!isAutomationEnabledForUid(config, uid)) {
      res.status(404).json({
        error: 'AUTOMATION_DISABLED',
        message: '此帳號尚未啟用背景自動化排程。',
      });
      return;
    }
    const itemId = String(req.params.id || '').trim();
    if (!isSafeCardId(itemId)) {
      res.status(400).json({ error: 'INVALID_QUEUE_ID', message: '佇列項目 ID 格式不合法。' });
      return;
    }
    try {
      const prefRef = db.collection('userPreferences').doc(uid);
      const nextQueue = await db.runTransaction(async (tx) => {
        const snap = await tx.get(prefRef);
        const existing = sanitizeAutomationQueue(snap.exists ? snap.data()?.automationQueue : []);
        const filtered = existing.filter((item) => item.id !== itemId);
        if (filtered.length !== existing.length) {
          tx.set(prefRef, { ownerId: uid, automationQueue: filtered }, { merge: true });
        }
        return filtered;
      });
      res.status(200).json({ ok: true, queue: nextQueue });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '取消佇列項目失敗。' });
    }
  });

  return router;
}
