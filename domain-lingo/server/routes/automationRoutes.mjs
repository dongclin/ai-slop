import express from 'express';
import {
  buildOwnerDocId,
  canonicalizeSourceUrl,
  isSafeCardId,
  normalizeAutomationCardCount,
  sanitizeAutomationQueue,
  sanitizeCardInput,
  sanitizeQueueStatusUpdate,
} from '../services/validators.mjs';

const DEFAULT_AUTOMATION_TOPIC = 'AI Engineering';

export function createAutomationRoutes({ db, config }) {
  const router = express.Router();

  // GET /api/automation/config -> Zero-PII topic, brief, cardCount, dedup URLs & pending YouTube queue for automation runs
  router.get('/config', async (req, res) => {
    const targetUid = req.automation.targetUid;
    try {
      const [prefSnap, cardsSnap] = await Promise.all([
        db.collection('userPreferences').doc(targetUid).get(),
        db.collection('cards').where('ownerId', '==', targetUid).get(),
      ]);

      const prefData = prefSnap.exists ? prefSnap.data() : null;
      const topic =
        typeof prefData?.automationTopic === 'string' && prefData.automationTopic.trim()
          ? prefData.automationTopic.trim()
          : DEFAULT_AUTOMATION_TOPIC;
      const brief =
        typeof prefData?.automationBrief === 'string'
          ? prefData.automationBrief.trim()
          : '';
      const cardCount = normalizeAutomationCardCount(prefData?.automationCardCount);

      const knownSet = new Set();
      for (const docSnap of cardsSnap.docs) {
        const canonical = canonicalizeSourceUrl(docSnap.data()?.sourceUrl ?? '');
        if (canonical) knownSet.add(canonical);
      }

      const dismissedSet = new Set();
      if (Array.isArray(prefData?.dismissedSourceUrls)) {
        for (const rawUrl of prefData.dismissedSourceUrls) {
          const canonical = canonicalizeSourceUrl(rawUrl);
          if (canonical) dismissedSet.add(canonical);
        }
      }

      const pendingQueue = sanitizeAutomationQueue(prefData?.automationQueue)
        .filter((item) => item.status === 'queued' || item.status === 'processing')
        .sort((a, b) => a.createdAt - b.createdAt);

      res.status(200).json({
        topic,
        brief,
        cardCount,
        knownSourceUrls: Array.from(knownSet),
        dismissedSourceUrls: Array.from(dismissedSet),
        pendingQueue,
      });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load automation config.' });
    }
  });

  // PATCH /api/automation/queue/:id -> Update status of a queued item (processing / failed / queued)
  router.patch('/queue/:id', async (req, res) => {
    const targetUid = req.automation.targetUid;
    const itemId = String(req.params.id || '').trim();
    if (!isSafeCardId(itemId)) {
      res.status(400).json({ error: 'INVALID_QUEUE_ID', message: 'Invalid queue item ID.' });
      return;
    }

    let update;
    try {
      update = sanitizeQueueStatusUpdate(req.body);
    } catch {
      res.status(400).json({
        error: 'INVALID_QUEUE_STATUS',
        message: 'Expected status in [queued, processing, failed].',
      });
      return;
    }

    try {
      const prefRef = db.collection('userPreferences').doc(targetUid);
      const updatedItem = await db.runTransaction(async (tx) => {
        const snap = await tx.get(prefRef);
        const queue = sanitizeAutomationQueue(snap.exists ? snap.data()?.automationQueue : []);
        const idx = queue.findIndex((item) => item.id === itemId);
        if (idx === -1) return null;

        const next = {
          ...queue[idx],
          status: update.status,
          updatedAt: Date.now(),
        };
        if (update.status === 'failed' && update.errorMessage) {
          next.errorMessage = update.errorMessage;
        } else {
          delete next.errorMessage;
        }
        const nextQueue = [...queue];
        nextQueue[idx] = next;
        tx.set(prefRef, { ownerId: targetUid, automationQueue: nextQueue }, { merge: true });
        return next;
      });

      if (!updatedItem) {
        res.status(404).json({ error: 'QUEUE_ITEM_NOT_FOUND', message: 'Queue item not found.' });
        return;
      }
      res.status(200).json({ ok: true, item: updatedItem });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update queue status.' });
    }
  });

  // POST /api/automation/inbox -> Push validated cards into target user's pending inbox (never directly active)
  router.post('/inbox', async (req, res) => {
    const targetUid = req.automation.targetUid;
    const rawCards = req.body?.cards;
    const maxPush = config.maxAutomationCardsPerPush ?? 30;
    const maxInbox = config.maxAutomationInboxCards ?? 150;

    if (!Array.isArray(rawCards) || rawCards.length === 0) {
      res.status(400).json({ error: 'INVALID_CARDS', message: 'Expected non-empty cards array.' });
      return;
    }
    if (rawCards.length > maxPush) {
      res.status(400).json({
        error: 'BATCH_TOO_LARGE',
        message: `At most ${maxPush} cards per automation push.`,
      });
      return;
    }

    const nowMs = Date.now();
    const dedupedById = new Map();
    try {
      for (const raw of rawCards) {
        const doc = sanitizeCardInput(raw, targetUid, nowMs, {
          forceStatus: 'inbox',
          forceOrigin: 'automation',
        });
        dedupedById.set(doc.cardId, doc);
      }
    } catch {
      res.status(400).json({
        error: 'INVALID_CARD_SCHEMA',
        message: 'Card payload failed strict schema validation.',
      });
      return;
    }
    const sanitizedDocs = Array.from(dedupedById.values());

    try {
      const existingSnap = await db.collection('cards').where('ownerId', '==', targetUid).get();
      const existingById = new Map();
      let existingInboxCount = 0;
      for (const docSnap of existingSnap.docs) {
        const data = docSnap.data();
        const cid = String(data?.cardId ?? '');
        if (cid) existingById.set(cid, data);
        if (data?.status === 'inbox') existingInboxCount += 1;
      }

      // P0 security guard: never overwrite existing active/archived cards or demote them to inbox.
      const conflictingIds = [];
      let netNewInboxCount = 0;
      for (const docData of sanitizedDocs) {
        const existing = existingById.get(docData.cardId);
        if (existing && existing.status !== 'inbox') {
          conflictingIds.push(docData.cardId);
        } else if (!existing) {
          netNewInboxCount += 1;
        }
      }
      if (conflictingIds.length > 0) {
        res.status(409).json({
          error: 'CARD_ID_CONFLICT',
          message: `Card IDs already exist outside inbox: ${conflictingIds.slice(0, 5).join(', ')}`,
        });
        return;
      }

      if (existingInboxCount + netNewInboxCount > maxInbox) {
        res.status(409).json({
          error: 'INBOX_FULL',
          message: `Pending inbox ceiling (${maxInbox} cards) reached.`,
        });
        return;
      }

      const batch = db.batch();
      const titles = new Set();
      const pushedCanonicalUrls = new Set();
      for (const docData of sanitizedDocs) {
        const docId = buildOwnerDocId(targetUid, docData.cardId);
        batch.set(db.collection('cards').doc(docId), docData);
        titles.add(docData.sourceTitle);
        const canonical = canonicalizeSourceUrl(docData.sourceUrl);
        if (canonical) pushedCanonicalUrls.add(canonical);
      }
      await batch.commit();

      // Auto-complete any matching queued URLs once their cards land in inbox
      if (pushedCanonicalUrls.size > 0) {
        const prefRef = db.collection('userPreferences').doc(targetUid);
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(prefRef);
          if (!snap.exists) return;
          const queue = sanitizeAutomationQueue(snap.data()?.automationQueue);
          const remaining = queue.filter(
            (item) => !pushedCanonicalUrls.has(canonicalizeSourceUrl(item.url))
          );
          if (remaining.length !== queue.length) {
            tx.set(prefRef, { ownerId: targetUid, automationQueue: remaining }, { merge: true });
          }
        });
      }

      res.status(200).json({
        count: sanitizedDocs.length,
        status: 'inbox',
        sourceTitles: Array.from(titles),
      });
    } catch {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to store inbox cards.' });
    }
  });

  return router;
}
