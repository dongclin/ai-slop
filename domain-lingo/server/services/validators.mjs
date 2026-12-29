import crypto from 'node:crypto';

export const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,100}$/;

export function hashUidForAudit(uid) {
  return crypto
    .createHash('sha256')
    .update(String(uid || 'anonymous'))
    .digest('hex')
    .slice(0, 12);
}

export function isSafeCardId(id) {
  if (typeof id !== 'string') return false;
  if (!SAFE_ID_RE.test(id)) return false;
  if (id.includes('..') || id.includes('__') || id.includes('/') || id.includes('\\')) {
    return false;
  }
  return true;
}

export function buildOwnerDocId(ownerId, cardId) {
  if (
    !ownerId ||
    typeof ownerId !== 'string' ||
    !/^[a-zA-Z0-9._-]{1,128}$/.test(ownerId) ||
    ownerId.includes('..') ||
    ownerId.includes('__')
  ) {
    throw new Error('INVALID_OWNER_ID');
  }
  if (!isSafeCardId(cardId)) {
    throw new Error('INVALID_CARD_ID');
  }
  return `${ownerId}__${cardId}`;
}

export function sanitizeExternalUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const QUEUE_STATUS_SET = new Set(['queued', 'processing', 'failed']);
export const MAX_AUTOMATION_QUEUE_ITEMS = 20;

export function extractCanonicalYoutubeUrl(raw) {
  const safe = sanitizeExternalUrl(raw);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
          videoId = parts[1] || '';
        }
      }
    }
    if (YOUTUBE_ID_RE.test(videoId)) {
      return { videoId, url: `https://youtu.be/${videoId}` };
    }
    return null;
  } catch {
    return null;
  }
}

export function canonicalizeSourceUrl(raw) {
  const yt = extractCanonicalYoutubeUrl(raw);
  if (yt) return yt.url;
  return sanitizeExternalUrl(raw);
}

export function sanitizeAutomationText(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeAutomationQueue(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const yt = extractCanonicalYoutubeUrl(raw.url);
    if (!yt) continue;
    const id = isSafeCardId(raw.id) ? raw.id : `q-${yt.videoId}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const status = QUEUE_STATUS_SET.has(raw.status) ? raw.status : 'queued';
    const title = sanitizeAutomationText(raw.title, 160);
    const topic = sanitizeAutomationText(raw.topic, 60) || 'AI Engineering';
    const note = sanitizeAutomationText(raw.note, 120);
    const errorMessage = status === 'failed' ? sanitizeAutomationText(raw.errorMessage, 120) : '';
    const createdAt = Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0
      ? Number(raw.createdAt)
      : Date.now();
    const updatedAt = Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) > 0
      ? Number(raw.updatedAt)
      : createdAt;
    out.push({
      id,
      url: yt.url,
      ...(title ? { title } : {}),
      topic,
      ...(note ? { note } : {}),
      status,
      ...(errorMessage ? { errorMessage } : {}),
      createdAt,
      updatedAt,
    });
    if (out.length >= MAX_AUTOMATION_QUEUE_ITEMS) break;
  }
  return out;
}

export function sanitizeQueueItemInput(raw, fallbackTopic, nowMs) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('INVALID_QUEUE_INPUT');
  }
  const yt = extractCanonicalYoutubeUrl(raw.url);
  if (!yt) {
    throw new Error('INVALID_YOUTUBE_URL');
  }
  const title = sanitizeAutomationText(raw.title, 160);
  const topic =
    sanitizeAutomationText(raw.topic, 60) ||
    sanitizeAutomationText(fallbackTopic, 60) ||
    'AI Engineering';
  const note = sanitizeAutomationText(raw.note, 120);
  return {
    id: `q-${yt.videoId}`,
    url: yt.url,
    ...(title ? { title } : {}),
    topic,
    ...(note ? { note } : {}),
    status: 'queued',
    createdAt: nowMs,
    updatedAt: nowMs,
  };
}

const MAX_OEMBED_BYTES = 16_384;

// Resolves video title via official public YouTube oEmbed endpoint (strictly pinned to canonical youtu.be/<11-char-id>).
export async function fetchYoutubeOEmbedTitle(rawUrl, fetchImpl = globalThis.fetch) {
  const yt = extractCanonicalYoutubeUrl(rawUrl);
  if (!yt || typeof fetchImpl !== 'function') return '';
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(yt.url)}&format=json`;
    const resp = await fetchImpl(endpoint, {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
    });
    if (!resp.ok) {
      await resp.body?.cancel?.().catch(() => undefined);
      return '';
    }
    const declaredLength = Number(resp.headers?.get?.('content-length') ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_OEMBED_BYTES) {
      await resp.body?.cancel?.().catch(() => undefined);
      return '';
    }
    let rawText = '';
    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_OEMBED_BYTES) {
          await reader.cancel().catch(() => undefined);
          return '';
        }
        rawText += decoder.decode(value, { stream: true });
      }
      rawText += decoder.decode();
    } else {
      rawText = await resp.text();
      if (Buffer.byteLength(rawText, 'utf8') > MAX_OEMBED_BYTES) return '';
    }
    const data = JSON.parse(rawText);
    return sanitizeAutomationText(data?.title, 160);
  } catch {
    return '';
  }
}

export function sanitizeQueueStatusUpdate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('INVALID_QUEUE_STATUS');
  }
  if (!QUEUE_STATUS_SET.has(raw.status)) {
    throw new Error('INVALID_QUEUE_STATUS');
  }
  const errorMessage =
    raw.status === 'failed' ? sanitizeAutomationText(raw.errorMessage, 120) : '';
  return {
    status: raw.status,
    ...(errorMessage ? { errorMessage } : {}),
  };
}

function clampStr(val, maxLen, fallback = '') {
  const s = typeof val === 'string' ? val.trim() : '';
  return (s || fallback).slice(0, maxLen);
}

const ALLOWED_CARD_FIELDS = new Set([
  'id',
  'cardId',
  'topic',
  'sourceTitle',
  'sourceUrl',
  'timestamp',
  'endTimestamp',
  'scenarioZh',
  'clozeEn',
  'answerPhrase',
  'fullSentenceEn',
  'plainEn',
  'nuanceZh',
  'cardType',
  'language',
  'status',
  'createdAt',
  'origin',
]);

export function sanitizeCardInput(raw, ownerId, nowMs, opts = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('INVALID_CARD_OBJECT');
  }
  // Reject unknown fields (including injected ownerId!)
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_CARD_FIELDS.has(key)) {
      throw new Error(`DISALLOWED_FIELD:${key}`);
    }
  }

  const rawId = typeof (raw.id ?? raw.cardId) === 'string' ? (raw.id ?? raw.cardId).trim() : '';
  if (!isSafeCardId(rawId)) {
    throw new Error('INVALID_CARD_ID');
  }
  const cardId = rawId;

  const scenarioZh = clampStr(raw.scenarioZh, 400);
  const answerPhrase = clampStr(raw.answerPhrase, 200);
  const fullSentenceEn = clampStr(raw.fullSentenceEn, 600);
  const clozeEn = clampStr(raw.clozeEn, 600) || fullSentenceEn;

  if (!scenarioZh || !answerPhrase || !fullSentenceEn) {
    throw new Error('MISSING_REQUIRED_CARD_FIELDS');
  }

  const rawType = typeof raw.cardType === 'string' ? raw.cardType.trim().toLowerCase() : 'frame';
  const cardType =
    rawType === 'term' || rawType === 'metaphor' || rawType === 'frame'
      ? rawType
      : 'frame';
  const language = raw.language === 'ja' ? 'ja' : 'en';
  const status = opts.forceStatus
    ? opts.forceStatus
    : raw.status === 'archived'
      ? 'archived'
      : 'active';
  const rawOrigin = typeof raw.origin === 'string' ? raw.origin.trim() : 'json_import';
  const origin = opts.forceOrigin
    ? opts.forceOrigin
    : rawOrigin === 'seed' ||
        rawOrigin === 'sheets' ||
        rawOrigin === 'json_import' ||
        rawOrigin === 'automation'
      ? rawOrigin
      : 'json_import';

  const endTimestamp = clampStr(raw.endTimestamp ?? '', 32);

  return {
    ownerId,
    cardId,
    topic: clampStr(raw.topic, 80, 'General'),
    sourceTitle: clampStr(raw.sourceTitle, 200, 'Deck'),
    sourceUrl: sanitizeExternalUrl(raw.sourceUrl ?? ''),
    timestamp: clampStr(raw.timestamp, 32),
    ...(endTimestamp ? { endTimestamp } : {}),
    scenarioZh,
    clozeEn,
    answerPhrase,
    fullSentenceEn,
    plainEn: clampStr(raw.plainEn, 400),
    nuanceZh: clampStr(raw.nuanceZh, 600),
    cardType,
    language,
    status,
    createdAt: clampStr(raw.createdAt, 40, new Date(nowMs).toISOString().slice(0, 10)),
    origin,
    updatedAt: nowMs,
  };
}

export function toClientCard(doc) {
  const endTimestamp = doc.endTimestamp ? String(doc.endTimestamp) : '';
  return {
    id: String(doc.cardId ?? ''),
    topic: String(doc.topic ?? 'General'),
    sourceTitle: String(doc.sourceTitle ?? ''),
    sourceUrl: sanitizeExternalUrl(String(doc.sourceUrl ?? '')),
    timestamp: String(doc.timestamp ?? ''),
    ...(endTimestamp ? { endTimestamp } : {}),
    scenarioZh: String(doc.scenarioZh ?? ''),
    clozeEn: String(doc.clozeEn ?? ''),
    answerPhrase: String(doc.answerPhrase ?? ''),
    fullSentenceEn: String(doc.fullSentenceEn ?? ''),
    plainEn: String(doc.plainEn ?? ''),
    nuanceZh: String(doc.nuanceZh ?? ''),
    cardType: doc.cardType || 'frame',
    language: doc.language === 'ja' ? 'ja' : 'en',
    status: doc.status || 'active',
    createdAt: String(doc.createdAt ?? ''),
    origin: doc.origin || 'json_import',
  };
}

export function sanitizeReviewInput(raw, ownerId, cardId) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('INVALID_REVIEW_OBJECT');
  }
  if (!isSafeCardId(cardId)) {
    throw new Error('INVALID_CARD_ID');
  }
  const box = Number(raw.box ?? 0);
  const streak = Number(raw.streak ?? 0);
  const lapses = Number(raw.lapses ?? 0);
  const nextReviewAt = Number(raw.nextReviewAt ?? 0);
  const lastReviewedAt = Number(raw.lastReviewedAt ?? Date.now());

  if (
    !Number.isFinite(box) ||
    !Number.isFinite(streak) ||
    !Number.isFinite(lapses) ||
    !Number.isFinite(nextReviewAt) ||
    !Number.isFinite(lastReviewedAt) ||
    lastReviewedAt <= 0
  ) {
    throw new Error('INVALID_REVIEW_NUMBERS');
  }

  const out = {
    ownerId,
    cardId,
    box: Math.min(Math.max(Math.round(box), 0), 5),
    streak: Math.min(Math.max(Math.round(streak), 0), 100000),
    lapses: Math.min(Math.max(Math.round(lapses), 0), 100000),
    nextReviewAt: Math.max(nextReviewAt, 0),
    lastReviewedAt,
  };

  if (typeof raw.masteryWeight === 'number' && Number.isFinite(raw.masteryWeight)) {
    out.masteryWeight = Math.min(Math.max(Math.round(raw.masteryWeight), 0), 100);
  }
  if (Array.isArray(raw.recentOutcomes)) {
    out.recentOutcomes = raw.recentOutcomes
      .filter((v) => v === 'again' || v === 'got_it')
      .slice(-5);
  }
  if (typeof raw.fsrsStability === 'number' && Number.isFinite(raw.fsrsStability)) {
    out.fsrsStability =
      Math.round(Math.min(Math.max(raw.fsrsStability, 0), 36500) * 10000) / 10000;
  }
  if (typeof raw.fsrsDifficulty === 'number' && Number.isFinite(raw.fsrsDifficulty)) {
    out.fsrsDifficulty =
      Math.round(Math.min(Math.max(raw.fsrsDifficulty, 1), 10) * 10000) / 10000;
  }
  if (typeof raw.fsrsState === 'number' && Number.isFinite(raw.fsrsState)) {
    out.fsrsState = Math.min(Math.max(Math.round(raw.fsrsState), 0), 3);
  }
  return out;
}

export const MIN_AUTOMATION_CARD_COUNT = 5;
export const MAX_AUTOMATION_CARD_COUNT = 30;

export function normalizeAutomationCardCount(raw) {
  if (raw === 'auto' || raw === undefined || raw === null) return 'auto';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(
      Math.max(Math.round(raw), MIN_AUTOMATION_CARD_COUNT),
      MAX_AUTOMATION_CARD_COUNT
    );
  }
  return 'auto';
}

export function sanitizePreferencesInput(raw, ownerId) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('INVALID_PREFERENCES_OBJECT');
  }
  const out = { ownerId };
  let validFields = 0;

  if (raw.displayMode === 'compact' || raw.displayMode === 'detail') {
    out.displayMode = raw.displayMode;
    validFields += 1;
  }
  if (raw.speechRate !== undefined) {
    const rawRate = Number(raw.speechRate);
    if (Number.isFinite(rawRate)) {
      out.speechRate = Math.min(Math.max(rawRate, 0.5), 1.5);
      validFields += 1;
    }
  }
  if (typeof raw.onboardingSeen === 'boolean') {
    out.onboardingSeen = raw.onboardingSeen;
    validFields += 1;
  }
  if (typeof raw.automationTopic === 'string') {
    const topic = sanitizeAutomationText(raw.automationTopic, 60);
    if (topic) {
      out.automationTopic = topic;
      validFields += 1;
    }
  }
  if (typeof raw.automationBrief === 'string') {
    out.automationBrief = sanitizeAutomationText(raw.automationBrief, 240);
    validFields += 1;
  }
  if (raw.automationCardCount === 'auto') {
    out.automationCardCount = 'auto';
    validFields += 1;
  } else if (
    typeof raw.automationCardCount === 'number' &&
    Number.isFinite(raw.automationCardCount)
  ) {
    out.automationCardCount = normalizeAutomationCardCount(raw.automationCardCount);
    validFields += 1;
  }

  if (validFields === 0) {
    throw new Error('EMPTY_PREFERENCES_UPDATE');
  }
  return out;
}
