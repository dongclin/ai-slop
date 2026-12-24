import type { User } from 'firebase/auth';
import { formatClozeDisplay } from '../domain/cloze';
import type {
  Card,
  CardLanguage,
  IngestQuotaStatus,
  ReviewRecord,
  UserPreferences,
  YouTubeIngestRequest,
  YouTubeIngestResponse,
} from '../domain/types';
import {
  normalizeCardType,
  normalizeStatus,
  SAFE_ID_RE,
  sanitizeExternalUrl,
  sanitizeYouTubeUrl,
} from '../domain/validation';
import type {
  CardRepository,
  ProgressRepository,
  Unsubscribe,
} from './interface';

const PLAYER_STORAGE_PREFIX = 'domain-lingo:player:';
const PLAYER_CARDS_KEY = `${PLAYER_STORAGE_PREFIX}cards`;
const PLAYER_REVIEWS_KEY = `${PLAYER_STORAGE_PREFIX}reviews`;
const PLAYER_BOOKMARKS_KEY = `${PLAYER_STORAGE_PREFIX}bookmarks`;
const PLAYER_PREFS_KEY = `${PLAYER_STORAGE_PREFIX}prefs`;

export function isLocalPlayerMode(): boolean {
  return Boolean(
    (globalThis as { __DOMAIN_LINGO_LOCAL_PLAYER__?: boolean })
      .__DOMAIN_LINGO_LOCAL_PLAYER__
  );
}

export function isSandboxMode(): boolean {
  return (
    isLocalPlayerMode() ||
    Boolean(
      (globalThis as { __DOMAIN_LINGO_SANDBOX__?: boolean })
        .__DOMAIN_LINGO_SANDBOX__
    )
  );
}

function safeReadStorage<T>(key: string): T | null {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore QuotaExceededError or opaque-origin SecurityError
  }
}

export function resetLocalPlayerStorage(): void {
  try {
    globalThis.localStorage?.removeItem(PLAYER_CARDS_KEY);
    globalThis.localStorage?.removeItem(PLAYER_REVIEWS_KEY);
    globalThis.localStorage?.removeItem(PLAYER_BOOKMARKS_KEY);
    globalThis.localStorage?.removeItem(PLAYER_PREFS_KEY);
  } catch {
    // Ignore opaque-origin SecurityError
  }
}

function pickStr(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function normalizeRawCards(raw: unknown, strictYouTubeOnly: boolean): Card[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const byId = new Map<string, Card>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = pickStr(rec, 'id', 'cardId');
    const scenarioZh = pickStr(rec, 'scenarioZh', 'scenario_zh');
    const answerPhrase = pickStr(rec, 'answerPhrase', 'answer_phrase');
    const fullSentenceEn = pickStr(rec, 'fullSentenceEn', 'full_sentence_en');
    if (!id || !SAFE_ID_RE.test(id) || !scenarioZh || !answerPhrase || !fullSentenceEn) {
      continue;
    }
    const endTimestamp = pickStr(rec, 'endTimestamp', 'end_timestamp');
    const rawLang = pickStr(rec, 'language', 'lang').toLowerCase();
    const rawUrl = pickStr(rec, 'sourceUrl', 'source_url');
    byId.set(id, {
      id,
      topic: pickStr(rec, 'topic') || 'General',
      sourceTitle: pickStr(rec, 'sourceTitle', 'source_title') || 'Custom Deck',
      sourceUrl: strictYouTubeOnly
        ? sanitizeYouTubeUrl(rawUrl)
        : sanitizeExternalUrl(rawUrl),
      timestamp: pickStr(rec, 'timestamp'),
      ...(endTimestamp ? { endTimestamp } : {}),
      scenarioZh,
      clozeEn: formatClozeDisplay(
        pickStr(rec, 'clozeEn', 'cloze_en'),
        fullSentenceEn,
        answerPhrase
      ),
      answerPhrase,
      fullSentenceEn,
      plainEn: pickStr(rec, 'plainEn', 'plain_en'),
      nuanceZh: pickStr(rec, 'nuanceZh', 'nuance_zh'),
      cardType: normalizeCardType(pickStr(rec, 'cardType', 'card_type')),
      language: rawLang === 'ja' ? 'ja' : 'en',
      status: normalizeStatus(pickStr(rec, 'status')),
      createdAt:
        pickStr(rec, 'createdAt', 'created_at') ||
        new Date().toISOString().slice(0, 10),
      origin: 'json_import',
    });
  }

  return byId.size > 0 ? Array.from(byId.values()) : null;
}

function parseInjectedSandboxCards(): Card[] | null {
  const raw = (globalThis as { __DOMAIN_LINGO_INITIAL_CARDS__?: unknown })
    .__DOMAIN_LINGO_INITIAL_CARDS__;
  return normalizeRawCards(raw, isLocalPlayerMode());
}

export function resolveSandboxDefaultLanguage(): CardLanguage {
  const custom = parseInjectedSandboxCards();
  if (!custom) return 'en';
  const hasEn = custom.some((c) => c.language !== 'ja');
  const hasJa = custom.some((c) => c.language === 'ja');
  return !hasEn && hasJa ? 'ja' : 'en';
}

export const SANDBOX_USER = {
  uid: 'sandbox_user',
  email: 'sandbox@domain-lingo.local',
  displayName: 'Sandbox Tester',
} as unknown as User;

export const SANDBOX_INITIAL_QUOTA: IngestQuotaStatus = {
  weeklyUsed: 2,
  weeklyLimit: 35,
  monthlyVideos: 4,
  monthlyMaxVideos: 50,
  monthlyUsd: 0.18,
  monthlyMaxUsd: 2.0,
  monthlyBlocked: false,
};

export const SANDBOX_SEED_CARDS: Card[] = [
  {
    id: 'sb-en-1',
    topic: 'AI Engineering',
    language: 'en',
    sourceTitle: 'Sample Deck · AI Engineering',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '描述「AI 寫程式速度很快，但最後還是得靠工程師審核把關」',
    clozeEn: 'You still need a ____ to review edge cases before shipping.',
    answerPhrase: 'human in the loop',
    fullSentenceEn:
      'You still need a human in the loop to review edge cases before shipping.',
    plainEn: 'a person checking the AI work',
    nuanceZh: '科技與 AI 團隊最常用術語，強調關鍵決策點保留人工介入，比手動檢查更精準專業。',
    cardType: 'term',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-en-2',
    topic: 'AI Engineering',
    language: 'en',
    sourceTitle: 'Sample Deck · AI Engineering',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '形容「把複雜的系統拆成小模組，出錯時比較容易定位」',
    clozeEn: 'Breaking it into small modules makes it much easier to ____.',
    answerPhrase: 'reason about',
    fullSentenceEn:
      'Breaking it into small modules makes it much easier to reason about.',
    plainEn: 'understand clearly',
    nuanceZh: '資深工程師在 Code Review 或架構討論的招牌動詞片語，指「有邏輯地推敲程式碼行為」。',
    cardType: 'frame',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-en-3',
    topic: 'AI Engineering',
    language: 'en',
    sourceTitle: 'Sample Deck · AI Engineering',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '提醒團隊「不要因為追求完美架構而過度設計」',
    clozeEn: 'Keep it simple first and avoid ____ before you hit real scale.',
    answerPhrase: 'premature optimization',
    fullSentenceEn:
      'Keep it simple first and avoid premature optimization before you hit real scale.',
    plainEn: 'optimizing too early',
    nuanceZh: '軟體工程經典用語，在設計評審時拿來勸阻過度複雜化特別有說服力。',
    cardType: 'term',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-en-4',
    topic: 'Product Strategy',
    language: 'en',
    sourceTitle: 'Sample Deck · Product Strategy',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '表達「先做一個小原型驗證，看看用戶真實反應再決定要不要放大」',
    clozeEn: 'Let us ship a lightweight sandbox to ____ before committing.',
    answerPhrase: 'test the waters',
    fullSentenceEn:
      'Let us ship a lightweight sandbox to test the waters before committing.',
    plainEn: 'try it out first',
    nuanceZh: '商業與產品會議超常見的自然比喻，語氣輕鬆但專業，代表低成本試水溫。',
    cardType: 'metaphor',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-ja-1',
    topic: '日常口語',
    language: 'ja',
    sourceTitle: '範例教材 · 日常表達',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '表達「就算心裡還帶著猶豫，依然選擇繼續往前嘗試」',
    clozeEn: '____ことで、初めて見える景色がある。',
    answerPhrase: '迷いながらも前へ進む',
    fullSentenceEn: '迷いながらも前へ進むことで、初めて見える景色がある。',
    plainEn: 'まよいながらも まえへ すすむ｜まよっても すすむ',
    nuanceZh: '「〜ながらも」帶有「雖然處於某狀態，卻仍…」的逆接語感，比單純用「けど」更有韻味。',
    cardType: 'frame',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-ja-2',
    topic: '日常口語',
    language: 'ja',
    sourceTitle: '範例教材 · 日常表達',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '形容「把重要的提醒好好記在心裡、不忘記」',
    clozeEn: '今日の学びをしっかり____。',
    answerPhrase: '胸に刻む',
    fullSentenceEn: '今日の学びをしっかり胸に刻む。',
    plainEn: 'むねに きざむ｜わすれない',
    nuanceZh: '直譯「刻在胸口」，是日文表達「銘記在心、深印腦海」最地道的高頻慣用語。',
    cardType: 'metaphor',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-ja-3',
    topic: '日常口語',
    language: 'ja',
    sourceTitle: '範例教材 · 日常表達',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '表達「不知不覺間，時間已經過去了」',
    clozeEn: '____、もうこんな時間になっていた。',
    answerPhrase: '気づけば',
    fullSentenceEn: '気づけば、もうこんな時間になっていた。',
    plainEn: 'きづけば｜いつのまにか',
    nuanceZh: '口語與敘事都極常用的開場轉折，「回過神來才發現…」，語氣非常自然流暢。',
    cardType: 'term',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-ja-4',
    topic: '商務日文',
    language: 'ja',
    sourceTitle: '範例教材 · 商務溝通',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '開會時委婉地說「這點我們先確認一下，稍後再回覆您」',
    clozeEn: 'そちらの件につきましては、____ご連絡いたします。',
    answerPhrase: '確認の上',
    fullSentenceEn: 'そちらの件につきましては、確認の上ご連絡いたします。',
    plainEn: 'かくにんの うえ｜かくにんしてから',
    nuanceZh: '日本職場書信與會議高頻句型，「〜の上（で）」表示「在完成某動作之後再進行下一步」。',
    cardType: 'frame',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
];

export class SandboxCardRepository implements CardRepository {
  private cards: Card[];

  constructor() {
    if (isLocalPlayerMode()) {
      const persisted = normalizeRawCards(
        safeReadStorage<unknown>(PLAYER_CARDS_KEY),
        true
      );
      this.cards = persisted ?? parseInjectedSandboxCards() ?? [...SANDBOX_SEED_CARDS];
    } else {
      this.cards = parseInjectedSandboxCards() ?? [...SANDBOX_SEED_CARDS];
    }
  }

  subscribeCards(
    _ownerId: string,
    onData: (cards: Card[], meta?: { fromCache: boolean }) => void
  ): Unsubscribe {
    onData([...this.cards], { fromCache: true });
    return () => {};
  }

  async upsertCards(_ownerId: string, incoming: Card[]): Promise<void> {
    const strictYouTube = isLocalPlayerMode();
    const byId = new Map<string, Card>();
    for (const c of this.cards) byId.set(c.id, c);
    for (const c of incoming) {
      byId.set(
        c.id,
        strictYouTube ? { ...c, sourceUrl: sanitizeYouTubeUrl(c.sourceUrl) } : c
      );
    }
    this.cards = Array.from(byId.values());
    if (strictYouTube) {
      safeWriteStorage(PLAYER_CARDS_KEY, this.cards);
    }
  }
}

export class SandboxProgressRepository implements ProgressRepository {
  private reviews = new Map<string, ReviewRecord>();
  private bookmarks = new Set<string>(
    parseInjectedSandboxCards() ? [] : ['sb-en-1', 'sb-ja-1']
  );
  private prefs: UserPreferences = {
    ownerId: 'sandbox_user',
    displayMode: 'compact',
    speechRate: 1.0,
    spreadsheetId: '',
    lastSyncedAt: null,
  };

  constructor() {
    if (!isLocalPlayerMode()) return;
    const savedReviews = safeReadStorage<Array<[string, ReviewRecord]>>(PLAYER_REVIEWS_KEY);
    if (Array.isArray(savedReviews)) {
      this.reviews = new Map(savedReviews);
    }
    const savedBookmarks = safeReadStorage<string[]>(PLAYER_BOOKMARKS_KEY);
    if (Array.isArray(savedBookmarks)) {
      this.bookmarks = new Set(savedBookmarks);
    }
    const savedPrefs = safeReadStorage<UserPreferences>(PLAYER_PREFS_KEY);
    if (savedPrefs && typeof savedPrefs === 'object') {
      this.prefs = { ...this.prefs, ...savedPrefs };
    }
  }

  subscribeReviews(
    _ownerId: string,
    onData: (reviews: Map<string, ReviewRecord>) => void
  ): Unsubscribe {
    onData(new Map(this.reviews));
    return () => {};
  }

  async saveReview(_ownerId: string, review: ReviewRecord): Promise<void> {
    this.reviews.set(review.cardId, review);
    if (isLocalPlayerMode()) {
      safeWriteStorage(PLAYER_REVIEWS_KEY, Array.from(this.reviews.entries()));
    }
  }

  async deleteReview(_ownerId: string, cardId: string): Promise<void> {
    this.reviews.delete(cardId);
    if (isLocalPlayerMode()) {
      safeWriteStorage(PLAYER_REVIEWS_KEY, Array.from(this.reviews.entries()));
    }
  }

  subscribeBookmarks(
    _ownerId: string,
    onData: (bookmarkedIds: Set<string>) => void
  ): Unsubscribe {
    onData(new Set(this.bookmarks));
    return () => {};
  }

  async setBookmark(
    _ownerId: string,
    cardId: string,
    starred: boolean
  ): Promise<void> {
    if (starred) this.bookmarks.add(cardId);
    else this.bookmarks.delete(cardId);
    if (isLocalPlayerMode()) {
      safeWriteStorage(PLAYER_BOOKMARKS_KEY, Array.from(this.bookmarks));
    }
  }

  subscribePreferences(
    _ownerId: string,
    onData: (prefs: UserPreferences | null) => void
  ): Unsubscribe {
    onData({ ...this.prefs });
    return () => {};
  }

  async savePreferences(_ownerId: string, prefs: UserPreferences): Promise<void> {
    this.prefs = { ...prefs };
    if (isLocalPlayerMode()) {
      safeWriteStorage(PLAYER_PREFS_KEY, this.prefs);
    }
  }
}

export function buildSandboxYouTubeResponse(
  payload: YouTubeIngestRequest,
  currentQuota: IngestQuotaStatus | null
): YouTubeIngestResponse {
  const lang: CardLanguage = payload.language === 'ja' ? 'ja' : 'en';
  const topic = payload.topicHint?.trim() || (lang === 'ja' ? '沙盒日文教材' : 'Sandbox Demo');
  const sourceTitle =
    lang === 'ja' ? '沙盒模擬匯入 · 日文影片' : 'Sandbox Mock Import · YouTube';
  const stamp = Date.now().toString(36);
  const sampleCard: Card =
    lang === 'ja'
      ? {
          id: `sb-mock-${stamp}`,
          topic,
          language: 'ja',
          sourceTitle,
          sourceUrl: payload.youtubeUrl || '',
          timestamp: '00:30',
          scenarioZh: '沙盒模擬匯入的日文表達範例',
          clozeEn: 'まずは小さなプロトタイプで____みよう。',
          answerPhrase: '試して',
          fullSentenceEn: 'まずは小さなプロトタイプで試してみよう。',
          plainEn: 'ためして',
          nuanceZh: '沙盒模式下不會真正呼叫 Vertex AI 或消耗額度。',
          cardType: 'frame',
          status: 'active',
          createdAt: new Date().toISOString().slice(0, 10),
          origin: 'seed',
        }
      : {
          id: `sb-mock-${stamp}`,
          topic,
          language: 'en',
          sourceTitle,
          sourceUrl: payload.youtubeUrl || '',
          timestamp: '01:00',
          scenarioZh: '沙盒模擬匯入的英文表達範例',
          clozeEn: 'We verify every UI change in a ____ before deploying.',
          answerPhrase: 'local sandbox',
          fullSentenceEn:
            'We verify every UI change in a local sandbox before deploying.',
          plainEn: 'safe test preview',
          nuanceZh: '沙盒模式下不會呼叫正式後端或消耗 AI 額度。',
          cardType: 'term',
          status: 'active',
          createdAt: new Date().toISOString().slice(0, 10),
          origin: 'seed',
        };

  const baseQuota = currentQuota ?? SANDBOX_INITIAL_QUOTA;
  return {
    language: lang,
    topic,
    sourceTitle,
    count: 1,
    cards: [sampleCard],
    quota: {
      ...baseQuota,
      weeklyUsed: baseQuota.weeklyUsed + 1,
    },
  };
}
