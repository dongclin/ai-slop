import crypto from 'node:crypto';

export const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,100}$/;
export const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
]);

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
  if (!ownerId || typeof ownerId !== 'string' || !/^[a-zA-Z0-9._-]{1,128}$/.test(ownerId)) {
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

/**
 * Zero-SSRF YouTube video ID extractor.
 * Rejects non-YouTube hosts, private IPs, metadata endpoints, and userinfo tricks.
 */
export function extractYouTubeVideoId(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) return null;

  let candidate = '';
  if (host === 'youtu.be') {
    candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
  } else if (parsed.pathname === '/watch') {
    candidate = parsed.searchParams.get('v') || '';
  } else if (
    parsed.pathname.startsWith('/shorts/') ||
    parsed.pathname.startsWith('/embed/') ||
    parsed.pathname.startsWith('/live/')
  ) {
    candidate = parsed.pathname.split('/')[2] || '';
  }

  return YOUTUBE_VIDEO_ID_RE.test(candidate) ? candidate : null;
}

export function parseTimestampToSeconds(raw) {
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/);
  if (!match) return 0;
  const hours = match[1] ? Number(match[1]) : 0;
  const mins = Number(match[2]);
  const secs = Number(match[3]);
  if (mins >= 60 || secs >= 60) return 0;
  return hours * 3600 + mins * 60 + secs;
}

export function buildCanonicalYouTubeUrl(videoId, timestamp) {
  if (!YOUTUBE_VIDEO_ID_RE.test(videoId)) return '';
  const seconds = parseTimestampToSeconds(timestamp);
  return seconds > 0
    ? `https://youtu.be/${videoId}?t=${seconds}`
    : `https://youtu.be/${videoId}`;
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

export function sanitizeCardInput(raw, ownerId, nowMs) {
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
  const status = raw.status === 'archived' ? 'archived' : 'active';
  const rawOrigin = typeof raw.origin === 'string' ? raw.origin.trim() : 'json_import';
  const origin =
    rawOrigin === 'seed' || rawOrigin === 'sheets' || rawOrigin === 'json_import'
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
  return out;
}

export function sanitizePreferencesInput(raw, ownerId) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('INVALID_PREFERENCES_OBJECT');
  }
  const displayMode = raw.displayMode === 'detail' ? 'detail' : 'compact';
  const rawRate = Number(raw.speechRate ?? 1.0);
  const speechRate = Number.isFinite(rawRate)
    ? Math.min(Math.max(rawRate, 0.5), 1.5)
    : 1.0;
  const spreadsheetId = clampStr(raw.spreadsheetId, 128);
  const out = {
    ownerId,
    displayMode,
    speechRate,
    spreadsheetId,
  };
  if (
    typeof raw.lastSyncedAt === 'number' &&
    Number.isFinite(raw.lastSyncedAt) &&
    raw.lastSyncedAt > 0
  ) {
    out.lastSyncedAt = raw.lastSyncedAt;
  }
  return out;
}
