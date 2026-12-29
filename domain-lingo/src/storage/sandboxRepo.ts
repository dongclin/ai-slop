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
  {
    id: 'sb-en-5',
    topic: 'Product Strategy',
    language: 'en',
    sourceTitle: 'Sample Deck · Product Strategy',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '建議把資源加碼投入已經驗證有效的核心體驗',
    clozeEn: 'We should ____ on our highest-retention workflow this quarter.',
    answerPhrase: 'double down',
    fullSentenceEn:
      'We should double down on our highest-retention workflow this quarter.',
    plainEn: 'invest much more effort',
    nuanceZh: '產品規劃與季度回顧極高頻用語，表示「對已見成效的方向加碼聚焦」。',
    cardType: 'frame',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-en-6',
    topic: 'System Design',
    language: 'en',
    sourceTitle: 'Sample Deck · System Design',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '指出某個共用服務一旦掛掉會拖垮整條主流程的單點風險',
    clozeEn: 'We need a fallback cache so this service is not a ____.',
    answerPhrase: 'single point of failure',
    fullSentenceEn:
      'We need a fallback cache so this service is not a single point of failure.',
    plainEn: 'one part that breaks everything',
    nuanceZh: '系統設計面試與架構評審必備術語，常用來點出高可用性的致命瓶頸。',
    cardType: 'term',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-en-7',
    topic: 'Leadership',
    language: 'en',
    sourceTitle: 'Sample Deck · Engineering Leadership',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '跨團隊協作前先把每個人的權責與決策邊界對齊清楚',
    clozeEn: 'Let us ____ on ownership before kicking off the migration.',
    answerPhrase: 'get on the same page',
    fullSentenceEn:
      'Let us get on the same page on ownership before kicking off the migration.',
    plainEn: 'agree on the same understanding',
    nuanceZh: '專案啟動或跨組同步時最道地的說法，語氣合作且不帶指責感。',
    cardType: 'frame',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-en-8',
    topic: 'Negotiation',
    language: 'en',
    sourceTitle: 'Sample Deck · Stakeholder Alignment',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '面對過大需求範圍時，委婉提議先切出第一階段可交付版本',
    clozeEn: 'Can we ____ on a v1 scope we can ship by Friday?',
    answerPhrase: 'meet halfway',
    fullSentenceEn:
      'Can we meet halfway on a v1 scope we can ship by Friday?',
    plainEn: 'compromise with each other',
    nuanceZh: '談判時釋出善意、尋求雙方折衷方案的自然口語，比 compromise 更柔和。',
    cardType: 'frame',
    status: 'active',
    createdAt: '2026-12-24',
    origin: 'seed',
  },
  {
    id: 'sb-en-9',
    topic: 'Daily Standup',
    language: 'en',
    sourceTitle: 'Sample Deck · Daily Standup',
    sourceUrl: '',
    timestamp: '',
    scenarioZh: '站會中快速回報目前卡關點，請同事協助解除阻礙',
    clozeEn: 'I am waiting on API credentials to ____ this deployment.',
    answerPhrase: 'unblock',
    fullSentenceEn:
      'I am waiting on API credentials to unblock this deployment.',
    plainEn: 'remove what is stopping',
    nuanceZh: '敏捷開發站會最高頻動詞，精準表達「排除卡點讓進度繼續推進」。',
    cardType: 'term',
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
    displayMode: 'detail',
    speechRate: 1.0,
    onboardingSeen: false,
    automationTopic: 'AI Engineering',
    automationBrief: '',
    automationCardCount: 'auto',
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

  async savePreferences(
    _ownerId: string,
    prefs: Partial<Omit<UserPreferences, 'ownerId'>> & { ownerId?: string }
  ): Promise<void> {
    this.prefs = { ...this.prefs, ...prefs, ownerId: this.prefs.ownerId };
  }
}
