import { formatClozeDisplay } from './cloze';
import type { Card } from './types';
import {
  normalizeCardType,
  normalizeStatus,
  SAFE_ID_RE,
  sanitizeExternalUrl,
  sanitizeYouTubeUrl,
} from './validation';

export function pickString(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

export interface NormalizeCardOptions {
  strictYouTubeOnly?: boolean;
  defaultSourceTitle?: string;
}

/**
 * Single source of truth for normalizing external/JSON card records across
 * JsonPasteIngestor and SandboxCardRepository.
 * Returns null if required fields are missing or id violates SAFE_ID_RE.
 */
export function normalizeRawCard(
  rec: Record<string, unknown>,
  options: NormalizeCardOptions = {}
): Card | null {
  const id = pickString(rec, 'id', 'cardId');
  const scenarioZh = pickString(rec, 'scenarioZh', 'scenario_zh');
  const answerPhrase = pickString(rec, 'answerPhrase', 'answer_phrase');
  const fullSentenceEn = pickString(rec, 'fullSentenceEn', 'full_sentence_en');
  if (!id || !SAFE_ID_RE.test(id) || !scenarioZh || !answerPhrase || !fullSentenceEn) {
    return null;
  }

  const endTimestamp = pickString(rec, 'endTimestamp', 'end_timestamp');
  const rawLang = pickString(rec, 'language', 'lang').toLowerCase();
  const rawUrl = pickString(rec, 'sourceUrl', 'source_url');
  const sourceUrl = options.strictYouTubeOnly
    ? sanitizeYouTubeUrl(rawUrl)
    : sanitizeExternalUrl(rawUrl);

  return {
    id,
    topic: pickString(rec, 'topic') || 'General',
    sourceTitle:
      pickString(rec, 'sourceTitle', 'source_title') ||
      options.defaultSourceTitle ||
      'JSON Import',
    sourceUrl,
    timestamp: pickString(rec, 'timestamp'),
    ...(endTimestamp ? { endTimestamp } : {}),
    scenarioZh,
    clozeEn: formatClozeDisplay(
      pickString(rec, 'clozeEn', 'cloze_en'),
      fullSentenceEn,
      answerPhrase
    ),
    answerPhrase,
    fullSentenceEn,
    plainEn: pickString(rec, 'plainEn', 'plain_en'),
    nuanceZh: pickString(rec, 'nuanceZh', 'nuance_zh'),
    cardType: normalizeCardType(pickString(rec, 'cardType', 'card_type')),
    language: rawLang === 'ja' ? 'ja' : 'en',
    status: normalizeStatus(pickString(rec, 'status')),
    createdAt:
      pickString(rec, 'createdAt', 'created_at') ||
      new Date().toISOString().slice(0, 10),
    origin: 'json_import',
  };
}
