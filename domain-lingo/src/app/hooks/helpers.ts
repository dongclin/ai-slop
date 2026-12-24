import type { Card, ReviewRecord, SwipeOutcome } from '../../domain/types';

export interface UndoSnapshot {
  card: Card;
  previousQueue: Card[];
  previousReview: ReviewRecord | undefined;
  outcome: SwipeOutcome;
}

export function formatUserError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message.trim();
  if (!msg) return fallback;
  if (msg.startsWith('{') && msg.includes('"operationType"')) {
    return '資料同步暫時失敗，請確認網路連線或重新登入後再試。';
  }
  if (msg.includes('401 Unauthorized')) {
    return 'Google 試算表授權已過期，請再點一次「同步試算表」重新授權。';
  }
  if (msg.includes('403') && /insufficient|scope|permission/i.test(msg)) {
    return '尚未取得試算表讀取權限，請再點一次「同步試算表」並勾選允許讀取。';
  }
  if (msg.startsWith('Google Workspace API Error')) {
    return '讀取 Google 試算表失敗，請確認試算表權限與網路連線後再試。';
  }
  return msg;
}

export function mergeCardsById(existing: Card[], incoming: Card[]): Card[] {
  const byId = new Map<string, Card>();
  for (const c of existing) byId.set(c.id, c);
  for (const c of incoming) byId.set(c.id, c);
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}
