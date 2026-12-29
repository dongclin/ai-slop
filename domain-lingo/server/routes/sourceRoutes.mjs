import express from 'express';
import { buildOwnerDocId, canonicalizeSourceUrl } from '../services/validators.mjs';

const MAX_DISMISSED_URLS = 100;

export function createSourceRoutes({ db }) {
  const router = express.Router();

  // POST /api/sources/archive -> Archive or unarchive a source's cards WITHOUT touching reviews, vocab bookmarks, or inbox cards
  router.post('/sources/archive', async (req, res) => {
    const uid = req.auth.uid;
    const sourceTitle =
      typeof req.body?.sourceTitle === 'string' ? req.body.sourceTitle.trim() : '';
    const archived = req.body?.archived !== false;
    if (!sourceTitle || sourceTitle.length > 200) {
      res.status(400).json({ error: 'INVALID_SOURCE_TITLE', message: '無效的教材名稱。' });
      return;
    }

    try {
      const snap = await db.collection('cards').where('ownerId', '==', uid).get();
      const matching = snap.docs.filter(
        (d) =>
          String(d.data()?.sourceTitle ?? '') === sourceTitle &&
          d.data()?.status !== 'inbox'
      );
      const nextStatus = archived ? 'archived' : 'active';
      const nowMs = Date.now();

      for (let i = 0; i < matching.length; i += 400) {
        const batch = db.batch();
        for (const docSnap of matching.slice(i, i + 400)) {
          batch.set(docSnap.ref, { status: nextStatus, updatedAt: nowMs }, { merge: true });
        }
        await batch.commit();
      }

      res.status(200).json({ sourceTitle, archived, count: matching.length });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '更新教材封存狀態失敗。' });
    }
  });

  // POST /api/sources/delete -> Permanently remove a source's cards + their reviews & vocab bookmarks
  router.post('/sources/delete', async (req, res) => {
    const uid = req.auth.uid;
    const sourceTitle =
      typeof req.body?.sourceTitle === 'string' ? req.body.sourceTitle.trim() : '';
    if (!sourceTitle || sourceTitle.length > 200) {
      res.status(400).json({ error: 'INVALID_SOURCE_TITLE', message: '無效的教材名稱。' });
      return;
    }

    try {
      const snap = await db.collection('cards').where('ownerId', '==', uid).get();
      const matching = snap.docs.filter(
        (d) =>
          String(d.data()?.sourceTitle ?? '') === sourceTitle &&
          d.data()?.status !== 'inbox'
      );
      const deletedIds = [];
      const refsToDelete = [];

      for (const docSnap of matching) {
        const cardId = String(docSnap.data()?.cardId ?? '');
        refsToDelete.push(docSnap.ref);
        if (cardId) {
          deletedIds.push(cardId);
          const ownerDocId = buildOwnerDocId(uid, cardId);
          refsToDelete.push(db.collection('reviews').doc(ownerDocId));
          refsToDelete.push(db.collection('vocabBookmarks').doc(ownerDocId));
        }
      }

      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = db.batch();
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }

      res.status(200).json({
        sourceTitle,
        deletedCards: deletedIds.length,
        deletedIds,
      });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '刪除教材失敗。' });
    }
  });

  // POST /api/sources/rename -> Rename a sourceTitle across caller's non-inbox cards without touching reviews or bookmarks
  router.post('/sources/rename', async (req, res) => {
    const uid = req.auth.uid;
    const oldTitle =
      typeof req.body?.oldTitle === 'string' ? req.body.oldTitle.trim() : '';
    const newTitle =
      typeof req.body?.newTitle === 'string' ? req.body.newTitle.trim() : '';
    if (!oldTitle || !newTitle || oldTitle.length > 200 || newTitle.length > 200) {
      res
        .status(400)
        .json({ error: 'INVALID_SOURCE_TITLE', message: '請輸入有效的教材名稱（1～200 字）。' });
      return;
    }

    try {
      const snap = await db.collection('cards').where('ownerId', '==', uid).get();
      const matching = snap.docs.filter(
        (d) =>
          String(d.data()?.sourceTitle ?? '') === oldTitle &&
          d.data()?.status !== 'inbox'
      );
      const nowMs = Date.now();

      for (let i = 0; i < matching.length; i += 400) {
        const batch = db.batch();
        for (const docSnap of matching.slice(i, i + 400)) {
          batch.set(docSnap.ref, { sourceTitle: newTitle, updatedAt: nowMs }, { merge: true });
        }
        await batch.commit();
      }

      res.status(200).json({ oldTitle, newTitle, count: matching.length });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '重新命名教材失敗。' });
    }
  });

  // POST /api/sources/accept -> Promote pending inbox cards for a source into caller's active deck
  router.post('/sources/accept', async (req, res) => {
    const uid = req.auth.uid;
    const sourceTitle =
      typeof req.body?.sourceTitle === 'string' ? req.body.sourceTitle.trim() : '';
    if (!sourceTitle || sourceTitle.length > 200) {
      res.status(400).json({ error: 'INVALID_SOURCE_TITLE', message: '無效的教材名稱。' });
      return;
    }

    try {
      const snap = await db.collection('cards').where('ownerId', '==', uid).get();
      const matching = snap.docs.filter(
        (d) =>
          String(d.data()?.sourceTitle ?? '') === sourceTitle &&
          d.data()?.status === 'inbox'
      );
      const nowMs = Date.now();

      for (let i = 0; i < matching.length; i += 400) {
        const batch = db.batch();
        for (const docSnap of matching.slice(i, i + 400)) {
          batch.set(docSnap.ref, { status: 'active', updatedAt: nowMs }, { merge: true });
        }
        await batch.commit();
      }

      res.status(200).json({ sourceTitle, acceptedCards: matching.length });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '收進詞庫失敗。' });
    }
  });

  // POST /api/sources/dismiss -> Delete pending inbox cards for a source and transactionally remember canonical URL(s)
  router.post('/sources/dismiss', async (req, res) => {
    const uid = req.auth.uid;
    const sourceTitle =
      typeof req.body?.sourceTitle === 'string' ? req.body.sourceTitle.trim() : '';
    if (!sourceTitle || sourceTitle.length > 200) {
      res.status(400).json({ error: 'INVALID_SOURCE_TITLE', message: '無效的教材名稱。' });
      return;
    }

    try {
      const cardsSnap = await db.collection('cards').where('ownerId', '==', uid).get();
      const matching = cardsSnap.docs.filter(
        (d) =>
          String(d.data()?.sourceTitle ?? '') === sourceTitle &&
          d.data()?.status === 'inbox'
      );

      const deletedIds = [];
      const refsToDelete = [];
      const newlyDismissedUrls = new Set();

      for (const docSnap of matching) {
        const data = docSnap.data();
        const cardId = String(data?.cardId ?? '');
        const canonicalUrl = canonicalizeSourceUrl(data?.sourceUrl ?? '');
        if (canonicalUrl) newlyDismissedUrls.add(canonicalUrl);
        refsToDelete.push(docSnap.ref);
        if (cardId) {
          deletedIds.push(cardId);
          const ownerDocId = buildOwnerDocId(uid, cardId);
          refsToDelete.push(db.collection('reviews').doc(ownerDocId));
          refsToDelete.push(db.collection('vocabBookmarks').doc(ownerDocId));
        }
      }

      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = db.batch();
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }

      if (matching.length > 0 && newlyDismissedUrls.size > 0) {
        const prefRef = db.collection('userPreferences').doc(uid);
        await db.runTransaction(async (tx) => {
          const prefSnap = await tx.get(prefRef);
          const dismissedUrls = new Set(
            Array.isArray(prefSnap.exists ? prefSnap.data()?.dismissedSourceUrls : null)
              ? prefSnap
                  .data()
                  .dismissedSourceUrls.map((u) => canonicalizeSourceUrl(u))
                  .filter(Boolean)
              : []
          );
          for (const url of newlyDismissedUrls) dismissedUrls.add(url);
          tx.set(
            prefRef,
            {
              ownerId: uid,
              dismissedSourceUrls: Array.from(dismissedUrls).slice(-MAX_DISMISSED_URLS),
            },
            { merge: true }
          );
        });
      }

      res.status(200).json({
        sourceTitle,
        dismissedCards: deletedIds.length,
        deletedIds,
      });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: '略過推薦教材失敗。' });
    }
  });

  return router;
}
