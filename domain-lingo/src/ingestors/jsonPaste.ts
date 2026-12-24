import { normalizeRawCard, pickString } from '../domain/normalizeCard';
import type { Card } from '../domain/types';
import { SAFE_ID_RE } from '../domain/validation';
import type { IngestResult, MaterialIngestor } from './interface';

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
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
      if (id && !SAFE_ID_RE.test(id)) {
        throw new Error(
          `第 ${idx + 1} 張卡片的 id「${id}」包含不允許字元，僅限英數字與 . _ -。`
        );
      }

      const card = normalizeRawCard(rec, { defaultSourceTitle: 'JSON Import' });
      if (!card) {
        throw new Error(
          `第 ${idx + 1} 張卡片缺少必要欄位（需包含 id、scenarioZh、answerPhrase、fullSentenceEn）。`
        );
      }

      if (byId.has(card.id)) {
        warnings.push(`偵測到重複卡片 ID「${card.id}」，已採用較後面的版本。`);
      }
      byId.set(card.id, card);
    });

    return {
      cards: Array.from(byId.values()),
      warnings,
    };
  }
}
