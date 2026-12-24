import { formatClozeDisplay } from '../domain/cloze';
import type { Card } from '../domain/types';
import {
  normalizeCardType,
  normalizeStatus,
  SAFE_ID_RE as VALID_ID_PATTERN,
  sanitizeExternalUrl,
} from '../domain/validation';
import type { IngestResult, MaterialIngestor } from './interface';

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function pickString(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

export class JsonPasteIngestor implements MaterialIngestor {
  readonly id = 'json_paste';
  readonly label = '貼上 JSON 卡包';

  canHandle(rawInput: string): boolean {
    const cleaned = stripCodeFences(rawInput);
    return cleaned.startsWith('[') || cleaned.startsWith('{');
  }

  async ingest(rawInput: string): Promise<IngestResult> {
    const cleaned = stripCodeFences(rawInput);
    if (!cleaned) {
      throw new Error('請貼上 JSON 卡包內容。');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error('JSON 格式不正確，請確認括號與引號是否完整。');
    }

    const rawItems: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { cards?: unknown[] }).cards)
        ? (parsed as { cards: unknown[] }).cards
        : [];

    if (rawItems.length === 0) {
      throw new Error('JSON 中找不到任何卡片陣列（請提供陣列或 { "cards": [...] }）。');
    }

    const byId = new Map<string, Card>();
    const warnings: string[] = [];

    rawItems.forEach((item, idx) => {
      if (!item || typeof item !== 'object') {
        throw new Error(`第 ${idx + 1} 張卡片格式錯誤：缺少必要欄位。`);
      }
      const rec = item as Record<string, unknown>;
      const id = pickString(rec, 'id', 'cardId');
      const scenarioZh = pickString(rec, 'scenarioZh', 'scenario_zh');
      const answerPhrase = pickString(rec, 'answerPhrase', 'answer_phrase');
      const fullSentenceEn = pickString(rec, 'fullSentenceEn', 'full_sentence_en');

      if (!id || !scenarioZh || !answerPhrase || !fullSentenceEn) {
        throw new Error(
          `第 ${idx + 1} 張卡片缺少必要欄位（需包含 id、scenarioZh、answerPhrase、fullSentenceEn）。`
        );
      }

      if (!VALID_ID_PATTERN.test(id)) {
        throw new Error(
          `第 ${idx + 1} 張卡片的 id「${id}」包含不允許字元，僅限英數字與 . _ -。`
        );
      }

      if (byId.has(id)) {
        warnings.push(`偵測到重複卡片 ID「${id}」，已採用較後面的版本。`);
      }

      const rawCloze = pickString(rec, 'clozeEn', 'cloze_en');
      const endTimestamp = pickString(rec, 'endTimestamp', 'end_timestamp');
      const rawLang = pickString(rec, 'language', 'lang').toLowerCase();
      byId.set(id, {
        id,
        topic: pickString(rec, 'topic') || 'General',
        sourceTitle: pickString(rec, 'sourceTitle', 'source_title') || '匯入卡包',
        sourceUrl: sanitizeExternalUrl(pickString(rec, 'sourceUrl', 'source_url')),
        timestamp: pickString(rec, 'timestamp'),
        ...(endTimestamp ? { endTimestamp } : {}),
        scenarioZh,
        clozeEn: formatClozeDisplay(rawCloze, fullSentenceEn, answerPhrase),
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
      });
    });

    return { cards: Array.from(byId.values()), warnings };
  }
}
