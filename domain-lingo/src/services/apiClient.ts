import type {
  AutomationQueueItem,
  Card,
  ReviewRecord,
  UserPreferences,
} from '../domain/types';
import { auth } from './firebase';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly data?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    data?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export interface BootstrapResponse {
  email: string;
  cards: Card[];
  reviews: ReviewRecord[];
  bookmarkedIds: string[];
  preferences: UserPreferences | null;
  automationEnabled?: boolean;
  automationQueue?: AutomationQueueItem[];
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiError(401, 'UNAUTHENTICATED', '請先登入 Google 帳號。');
  }

  const idToken = await user.getIdToken();
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${idToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    cache: 'no-store',
  });

  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      res.status,
      String(body.error ?? 'API_ERROR'),
      String(body.message ?? '伺服器請求失敗，請稍後再試。'),
      body
    );
  }
  return body as T;
}

export const zeroTrustApi = {
  bootstrap(): Promise<BootstrapResponse> {
    return apiFetch<BootstrapResponse>('/api/bootstrap', { method: 'GET' });
  },

  upsertCards(cards: Card[]): Promise<{ count: number; cards: Card[] }> {
    return apiFetch('/api/cards/upsert', {
      method: 'POST',
      body: JSON.stringify({ cards }),
    });
  },

  saveReview(review: ReviewRecord): Promise<{ ok: boolean }> {
    return apiFetch(`/api/reviews/${encodeURIComponent(review.cardId)}`, {
      method: 'PUT',
      body: JSON.stringify(review),
    });
  },

  deleteReview(cardId: string): Promise<{ ok: boolean }> {
    return apiFetch(`/api/reviews/${encodeURIComponent(cardId)}`, {
      method: 'DELETE',
    });
  },

  setBookmark(cardId: string, starred: boolean): Promise<{ ok: boolean }> {
    return apiFetch(`/api/bookmarks/${encodeURIComponent(cardId)}`, {
      method: starred ? 'PUT' : 'DELETE',
    });
  },

  savePreferences(
    prefs: Partial<Omit<UserPreferences, 'ownerId'>>
  ): Promise<{ ok: boolean }> {
    return apiFetch('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
  },

  archiveSource(
    sourceTitle: string,
    archived: boolean
  ): Promise<{ sourceTitle: string; archived: boolean; count: number }> {
    return apiFetch('/api/sources/archive', {
      method: 'POST',
      body: JSON.stringify({ sourceTitle, archived }),
    });
  },

  deleteSource(
    sourceTitle: string
  ): Promise<{ sourceTitle: string; deletedCards: number; deletedIds: string[] }> {
    return apiFetch('/api/sources/delete', {
      method: 'POST',
      body: JSON.stringify({ sourceTitle }),
    });
  },

  renameSource(
    oldTitle: string,
    newTitle: string
  ): Promise<{ oldTitle: string; newTitle: string; count: number }> {
    return apiFetch('/api/sources/rename', {
      method: 'POST',
      body: JSON.stringify({ oldTitle, newTitle }),
    });
  },

  acceptSource(
    sourceTitle: string
  ): Promise<{ sourceTitle: string; acceptedCards: number }> {
    return apiFetch('/api/sources/accept', {
      method: 'POST',
      body: JSON.stringify({ sourceTitle }),
    });
  },

  dismissSource(
    sourceTitle: string
  ): Promise<{ sourceTitle: string; dismissedCards: number; deletedIds: string[] }> {
    return apiFetch('/api/sources/dismiss', {
      method: 'POST',
      body: JSON.stringify({ sourceTitle }),
    });
  },

  enqueueUrl(
    url: string,
    topic: string,
    note?: string
  ): Promise<{ item: AutomationQueueItem; queue: AutomationQueueItem[] }> {
    return apiFetch('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ url, topic, ...(note ? { note } : {}) }),
    });
  },

  cancelQueueItem(
    id: string
  ): Promise<{ ok: boolean; queue: AutomationQueueItem[] }> {
    return apiFetch(`/api/queue/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
