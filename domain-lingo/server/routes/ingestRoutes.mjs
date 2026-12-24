import express from 'express';
import { hashUidForAudit } from '../middleware/auth.mjs';
import {
  estimateCostUsd,
  getQuotaStatus,
  reconcileMonthlyCost,
  reserveIngestQuota,
  rollbackIngestQuota,
} from '../services/quota.mjs';
import {
  buildOwnerDocId,
  extractYouTubeVideoId,
  toClientCard,
} from '../services/validators.mjs';
import {
  fetchYouTubeMetadata,
  generateCardsWithVertexAI,
  normalizeGeneratedCards,
} from '../services/youtubeIngest.mjs';

export function createIngestRoutes({
  db,
  config,
  getAccessToken,
  fetchImpl = fetch,
  onMonthlyExceeded,
  auditLog,
}) {
  const router = express.Router();
  let inFlightIngests = 0;

  // POST /api/ingest/youtube -> Zero-SSRF, Zero-Scraping, Zero-API-Key (Vertex AI ADC), Atomic Reserve-First Quota
  router.post('/ingest/youtube', async (req, res) => {
    const uid = req.auth.uid;
    const rawUrl = String(req.body?.youtubeUrl || '').trim();
    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({
        error: 'INVALID_YOUTUBE_URL',
        message: '請提供有效的 YouTube 影片連結（youtube.com 或 youtu.be）。',
      });
      return;
    }

    const userTranscript =
      typeof req.body?.transcriptText === 'string' ? req.body.transcriptText.trim() : '';
    if (userTranscript.length > config.maxTranscriptChars) {
      res.status(413).json({
        error: 'TRANSCRIPT_TOO_LARGE',
        message: `手動逐字稿長度不得超過 ${config.maxTranscriptChars} 字元。`,
      });
      return;
    }

    const language = req.body?.language === 'ja' ? 'ja' : 'en';
    const allowDirectVideo = req.body?.allowDirectVideo === true;
    const useDirectYouTubeUri = Boolean(
      !userTranscript && allowDirectVideo && config.allowDirectYouTubeFallback
    );

    // Policy-compliant: never scrape YouTube captions on the server.
    // Require either user-supplied transcript text or explicit opt-in to official Vertex AI YouTube URL processing.
    if (!userTranscript && !useDirectYouTubeUri) {
      res.status(422).json({
        error: 'TRANSCRIPT_UNAVAILABLE',
        message:
          language === 'ja'
            ? '為符合 YouTube 平台規範，後端不自動爬取字幕。請貼上日文逐字稿（最省額度），或勾選下方「允許 AI 直接分析公開影片」（Vertex AI 官方影音理解，僅建議 10 分鐘內短片）。'
            : '為符合 YouTube 平台規範，後端不自動爬取字幕。請貼上英文逐字稿（最省額度），或勾選下方「允許 AI 直接分析公開影片」（Vertex AI 官方影音理解，僅建議 10 分鐘內短片）。',
        videoId,
      });
      return;
    }

    if (inFlightIngests >= config.maxConcurrentIngests) {
      res.status(429).json({
        error: 'SERVER_BUSY',
        message: '目前已有影片正在 AI 轉換中，請幾秒後再試。',
      });
      return;
    }

    inFlightIngests += 1;
    let reservation = null;
    let aiCalled = false;

    try {
      // Reserve conservative direct-video token budget when using Vertex AI multimodal YouTube URL
      // so a single video cannot slip past the monthly USD hard-stop before reconciliation.
      const estimatedInputTokens = useDirectYouTubeUri
        ? config.directVideoReserveInputTokens || 360_000
        : Math.max(Math.ceil(userTranscript.length / 3.5), 1000);
      const estimatedWorstCaseUsd = estimateCostUsd(
        estimatedInputTokens,
        config.maxOutputTokens,
        config
      );

      reservation = await reserveIngestQuota(db, {
        uid,
        estimatedWorstCaseUsd,
        config,
        onMonthlyExceeded: async (payload) => {
          auditLog('monthly_hard_stop_notified', {
            requestId: req.requestId,
            ...payload,
          });
          if (typeof onMonthlyExceeded === 'function') {
            await onMonthlyExceeded(payload);
          }
        },
      });

      if (!reservation.ok) {
        auditLog(
          reservation.reason === 'MONTHLY_QUOTA_EXCEEDED'
            ? 'monthly_hard_stop'
            : 'weekly_quota_exceeded',
          {
            requestId: req.requestId,
            uidHash: hashUidForAudit(uid),
            weeklyUsed: reservation.weeklyUsed,
            monthlyVideos: reservation.monthlyVideos,
          }
        );
        const weeklyLimit = config.weeklyUserVideoLimit ?? 35;
        const message =
          reservation.reason === 'MONTHLY_QUOTA_EXCEEDED'
            ? `本月全站影片轉卡額度已達上限（${config.monthlyMaxVideos} 支或 US$${config.monthlyMaxUsd}），已暫停新請求並通知管理員，將於下月 1 日自動恢復。`
            : `你本週已使用 ${weeklyLimit} / ${weeklyLimit} 次影片轉卡額度，將於下週一 00:00 自動重置！`;
        res.status(429).json({
          error: reservation.reason,
          message,
          quota: {
            weeklyUsed: reservation.weeklyUsed,
            weeklyLimit,
            monthlyVideos: reservation.monthlyVideos,
            monthlyMaxVideos: config.monthlyMaxVideos,
            monthlyUsd: reservation.monthlyUsd,
            monthlyMaxUsd: config.monthlyMaxUsd,
            monthlyBlocked: reservation.reason === 'MONTHLY_QUOTA_EXCEEDED',
          },
        });
        return;
      }

      let videoTitle =
        typeof req.body?.videoTitle === 'string' ? req.body.videoTitle.trim().slice(0, 160) : '';

      // Optional title enrichment via official public YouTube oEmbed (non-blocking)
      if (!videoTitle) {
        const meta = await fetchYouTubeMetadata(videoId, fetchImpl);
        if (meta?.title) {
          videoTitle = meta.title;
        }
      }

      aiCalled = true;
      const aiResult = await generateCardsWithVertexAI({
        videoId,
        videoTitle,
        transcript: userTranscript,
        useDirectYouTubeUri,
        language,
        cardCount: req.body?.cardCount ?? 20,
        topicHint: typeof req.body?.topicHint === 'string' ? req.body.topicHint : '',
        config,
        getAccessToken,
        fetchImpl,
      });

      const actualUsd = estimateCostUsd(
        aiResult.promptTokenCount || estimatedInputTokens,
        aiResult.candidatesTokenCount || 2000,
        config
      );
      await reconcileMonthlyCost(db, {
        monthKey: reservation.monthKey,
        reservedUsd: reservation.reservedUsd,
        actualUsd,
      });

      const nowMs = Date.now();
      const cardDocs = normalizeGeneratedCards({
        videoId,
        topic: aiResult.topic,
        sourceTitle: aiResult.sourceTitle,
        language,
        rawCards: aiResult.rawCards,
        ownerId: uid,
        nowMs,
      });

      if (cardDocs.length === 0) {
        res.status(502).json({
          error: 'EMPTY_GENERATION',
          message: 'AI 未能萃取出有效卡片，請換一段逐字稿或影片再試。',
        });
        return;
      }

      const batch = db.batch();
      for (const docData of cardDocs) {
        const docId = buildOwnerDocId(uid, docData.cardId);
        batch.set(db.collection('cards').doc(docId), docData);
      }
      await batch.commit();

      const updatedQuota = await getQuotaStatus(db, uid, config);
      res.status(200).json({
        topic: aiResult.topic,
        sourceTitle: aiResult.sourceTitle,
        language,
        count: cardDocs.length,
        cards: cardDocs.map(toClientCard),
        quota: updatedQuota,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message.slice(0, 80) : 'unknown';
      const isSpendCap = reason === 'VERTEX_AI_SPEND_CAP_BREACHED';
      const isVideoUnavailable = reason === 'VERTEX_AI_VIDEO_UNAVAILABLE';
      auditLog('ingest_upstream_error', {
        requestId: req.requestId,
        uidHash: hashUidForAudit(uid),
        reason,
      });
      if (reservation?.ok && (!aiCalled || isSpendCap)) {
        await rollbackIngestQuota(db, {
          uid,
          weekKey: reservation.weekKey,
          dayKey: reservation.dayKey,
          monthKey: reservation.monthKey,
          reservedUsd: reservation.reservedUsd,
        }).catch(() => undefined);
      }
      if (isSpendCap) {
        res.status(429).json({
          error: 'SPEND_CAP_BREACHED',
          message:
            'GCP Vertex AI 消費上限已達標，已暫停 AI 呼叫。你可以切到「進階：貼上 JSON」複製免費 Prompt 範本匯入，或到 GCP Billing 調整上限。',
        });
        return;
      }
      if (isVideoUnavailable) {
        res.status(422).json({
          error: 'VIDEO_UNAVAILABLE',
          message:
            'Vertex AI 無法讀取此影片（僅支援公開且約 45 分鐘以內的 YouTube 影片）。請改貼逐字稿或使用免費 Prompt 範本匯入。',
        });
        return;
      }
      res.status(502).json({
        error: 'INGEST_UPSTREAM_ERROR',
        message: '影片轉卡暫時發生錯誤，請稍後再試。',
      });
    } finally {
      inFlightIngests = Math.max(inFlightIngests - 1, 0);
    }
  });

  return router;
}
