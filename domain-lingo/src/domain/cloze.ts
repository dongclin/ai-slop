import type { SentenceSegment } from './types';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskToken(token: string): string {
  if (!token) return '';
  if (token === '/') return '/';

  if (!/[A-Za-z]/.test(token)) {
    const chars = Array.from(token);
    if (chars.length <= 1) return token;
    return chars[0] + chars.slice(1).map((ch) => (/[、。！？「」『』（）・\s]/.test(ch) ? ch : '_')).join('');
  }

  return token
    .split('-')
    .map((part) => {
      if (!part) return '';
      let firstLetterSeen = false;
      let out = '';
      for (const ch of part) {
        if (/[A-Za-z]/.test(ch)) {
          if (!firstLetterSeen) {
            out += ch;
            firstLetterSeen = true;
          } else {
            out += '_';
          }
        } else {
          out += ch;
        }
      }
      return out;
    })
    .join('-');
}

export function buildClozeHint(answerPhrase: string): string {
  const trimmed = answerPhrase.trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\s+/)
    .map(maskToken)
    .join(' ');
}

export function splitHighlightedSentence(
  fullSentence: string,
  answerPhrase: string
): SentenceSegment[] {
  if (!fullSentence) return [];
  const targets = answerPhrase
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);

  if (targets.length === 0) {
    return [{ text: fullSentence, highlighted: false }];
  }

  const pattern = new RegExp(
    `(${targets.map(escapeRegExp).join('|')})`,
    'gi'
  );
  const rawParts = fullSentence.split(pattern).filter((segment) => segment.length > 0);
  const lowerTargets = new Set(targets.map((t) => t.toLowerCase()));

  return rawParts.map((segment) => ({
    text: segment,
    highlighted: lowerTargets.has(segment.toLowerCase()),
  }));
}

export function formatClozeDisplay(
  clozeEn: string,
  fullSentenceEn: string,
  answerPhrase: string
): string {
  const trimmedCloze = clozeEn.trim();
  if (trimmedCloze && trimmedCloze.includes('____')) {
    return trimmedCloze;
  }

  const segments = splitHighlightedSentence(fullSentenceEn, answerPhrase);
  if (segments.some((s) => s.highlighted)) {
    return segments.map((s) => (s.highlighted ? '____' : s.text)).join('');
  }

  return trimmedCloze || fullSentenceEn;
}

/**
 * Extracts a single contiguous target phrase (strips legacy "/" composite splits)
 * so 4-choice quiz options never leak the answer via structural "/" mismatch.
 */
export function extractPrimaryPhrase(answerPhrase: string): string {
  const parts = answerPhrase
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  return parts[0] ?? answerPhrase.trim();
}

/**
 * Formats a Quiz cloze prompt using a single uniform blank (`______`)
 * without leaking word counts (`____ ____ ____`) or multi-blank `/` giveaways.
 */
export function formatQuizClozeDisplay(
  clozeEn: string,
  fullSentenceEn: string,
  answerPhrase: string
): string {
  const primary = extractPrimaryPhrase(answerPhrase);
  if (fullSentenceEn && primary) {
    const segments = splitHighlightedSentence(fullSentenceEn, primary);
    if (segments.some((s) => s.highlighted)) {
      return segments.map((s) => (s.highlighted ? '______' : s.text)).join('');
    }
  }

  const fallback = formatClozeDisplay(clozeEn, fullSentenceEn, primary);
  // Collapse repeated word-count underscore hints like "____ ____ ____" into a single uniform blank
  return fallback.replace(/(?:_{2,}\s*)+/g, '______ ');
}
