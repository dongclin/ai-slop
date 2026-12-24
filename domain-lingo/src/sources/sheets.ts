import { formatClozeDisplay } from '../domain/cloze';
import type { Card } from '../domain/types';
import {
  normalizeCardType,
  normalizeStatus,
  SAFE_ID_RE,
  sanitizeExternalUrl,
} from '../domain/validation';
import { fetchWorkspaceApi } from '../services/googleAuth';
import type { CardSource } from './interface';

export { sanitizeExternalUrl };

export function parseSheetRowsToCards(rows: string[][]): Card[] {
  if (!rows || rows.length < 2) return [];

  const headerIndex = new Map<string, number>();
  rows[0].forEach((header, idx) => {
    const key = header.trim().toLowerCase();
    if (key) headerIndex.set(key, idx);
  });

  const readCell = (row: string[], key: string): string => {
    const idx = headerIndex.get(key);
    if (idx === undefined || idx >= row.length) return '';
    return (row[idx] ?? '').trim();
  };

  const byId = new Map<string, Card>();
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => !cell || !cell.trim())) continue;

    const id = readCell(row, 'id');
    const scenarioZh = readCell(row, 'scenario_zh');
    const answerPhrase = readCell(row, 'answer_phrase');
    const fullSentenceEn = readCell(row, 'full_sentence_en');
    if (
      !id ||
      !SAFE_ID_RE.test(id) ||
      !scenarioZh ||
      !answerPhrase ||
      !fullSentenceEn
    ) {
      continue;
    }

    const rawCloze = readCell(row, 'cloze_en');
    byId.set(id, {
      id,
      topic: readCell(row, 'topic') || 'General',
      sourceTitle: readCell(row, 'source_title') || 'Google Sheet',
      sourceUrl: sanitizeExternalUrl(readCell(row, 'source_url')),
      timestamp: readCell(row, 'timestamp'),
      scenarioZh,
      clozeEn: formatClozeDisplay(rawCloze, fullSentenceEn, answerPhrase),
      answerPhrase,
      fullSentenceEn,
      plainEn: readCell(row, 'plain_en'),
      nuanceZh: readCell(row, 'nuance_zh'),
      cardType: normalizeCardType(readCell(row, 'card_type')),
      status: normalizeStatus(readCell(row, 'status')),
      createdAt: readCell(row, 'created_at') || new Date().toISOString().slice(0, 10),
      origin: 'sheets',
    });
  }

  return Array.from(byId.values());
}

export class GoogleSheetsCardSource implements CardSource {
  readonly id = 'google_sheets';
  private readonly spreadsheetId: string;

  constructor(spreadsheetId: string) {
    this.spreadsheetId = spreadsheetId;
  }

  async fetchCards(): Promise<Card[]> {
    const encodedId = encodeURIComponent(this.spreadsheetId.trim());
    if (!encodedId) {
      throw new Error('請先設定 Google 試算表 ID。');
    }

    const meta = await fetchWorkspaceApi<{
      sheets?: Array<{ properties?: { title?: string } }>;
    }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=sheets.properties.title`
    );

    const titles = (meta.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t));

    const targetTitle =
      titles.find((t) => t.toLowerCase() === 'cards') ?? titles[0];
    const range = targetTitle
      ? `'${targetTitle.replace(/'/g, "''")}'!A:N`
      : 'A:N';

    const data = await fetchWorkspaceApi<{ values?: string[][] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values/${encodeURIComponent(range)}`
    );

    return parseSheetRowsToCards(data.values ?? []);
  }
}
