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
  'www.youtube-nocookie.com',
  'youtu.be',
]);

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export function extractYoutubeVideoId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
    } else if (ALLOWED_YOUTUBE_HOSTS.has(host)) {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') ?? '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') {
          videoId = parts[1] ?? '';
        }
      }
    }
    return YOUTUBE_ID_RE.test(videoId) ? videoId : null;
  } catch {
    return null;
  }
}

export function canonicalizeYoutubeUrl(
  raw: string
): { videoId: string; id: string; url: string } | null {
  const videoId = extractYoutubeVideoId(raw);
  if (!videoId) return null;
  return { videoId, id: `q-${videoId}`, url: `https://youtu.be/${videoId}` };
}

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
