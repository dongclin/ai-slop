import type { CardStatus, CardType } from './types';

export const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,100}$/;

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
]);

export function sanitizeYouTubeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      ALLOWED_YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizeCardType(raw: string): CardType {
  const lower = raw.trim().toLowerCase();
  if (lower === 'term' || lower === 'metaphor' || lower === 'frame') {
    return lower;
  }
  return 'frame';
}

export function normalizeStatus(raw: string): CardStatus {
  return raw.trim().toLowerCase() === 'archived' ? 'archived' : 'active';
}

const SPREADSHEET_ID_RE = /^[a-zA-Z0-9_-]{10,128}$/;

export function extractSpreadsheetId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,128})/);
  if (urlMatch) return urlMatch[1];
  return SPREADSHEET_ID_RE.test(trimmed) ? trimmed : '';
}
