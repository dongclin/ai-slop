import type { User } from 'firebase/auth';
import { normalizeRawCard } from '../domain/normalizeCard';
import type { Card, ReviewRecord, UserPreferences } from '../domain/types';
import { sanitizeYouTubeUrl } from '../domain/validation';
import type {
  CardRepository,
  ProgressRepository,
  ProgressSnapshot,
} from './interface';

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

function parseInjectedSandboxCards(): Card[] | null {
  const raw = (globalThis as { __DOMAIN_LINGO_INITIAL_CARDS__?: unknown })
    .__DOMAIN_LINGO_INITIAL_CARDS__;
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const strictYouTubeOnly = isLocalPlayerMode();
  const byId = new Map<string, Card>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const card = normalizeRawCard(item as Record<string, unknown>, {
      strictYouTubeOnly,
      defaultSourceTitle: 'Custom Deck',
    });
    if (card) byId.set(card.id, card);
  }
  return byId.size > 0 ? Array.from(byId.values()) : null;
}

export const SANDBOX_USER = {
  uid: 'sandbox_user',
  email: 'sandbox@domain-lingo.local',
  displayName: 'Sandbox Tester',
} as unknown as User;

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
];

export class SandboxCardRepository implements CardRepository {
  private cards: Card[] = parseInjectedSandboxCards() ?? [...SANDBOX_SEED_CARDS];

  async loadCards(_ownerId: string): Promise<Card[]> {
    return [...this.cards];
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
  }
}

export class SandboxProgressRepository implements ProgressRepository {
  private reviews = new Map<string, ReviewRecord>();
  private bookmarks = new Set<string>(
    parseInjectedSandboxCards() ? [] : ['sb-en-1']
  );
  private prefs: UserPreferences = {
    ownerId: 'sandbox_user',
    displayMode: 'compact',
    speechRate: 1.0,
    spreadsheetId: '',
    lastSyncedAt: null,
  };

  async loadProgress(_ownerId: string): Promise<ProgressSnapshot> {
    return {
      reviews: new Map(this.reviews),
      bookmarkedIds: new Set(this.bookmarks),
      preferences: { ...this.prefs },
    };
  }

  async saveReview(_ownerId: string, review: ReviewRecord): Promise<void> {
    this.reviews.set(review.cardId, review);
  }

  async deleteReview(_ownerId: string, cardId: string): Promise<void> {
    this.reviews.delete(cardId);
  }

  async setBookmark(
    _ownerId: string,
    cardId: string,
    starred: boolean
  ): Promise<void> {
    if (starred) this.bookmarks.add(cardId);
    else this.bookmarks.delete(cardId);
  }

  async savePreferences(_ownerId: string, prefs: UserPreferences): Promise<void> {
    this.prefs = { ...prefs };
  }
}
