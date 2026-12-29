export type CardType = 'term' | 'metaphor' | 'frame';
export type CardLanguage = 'en' | 'ja';
export type CardStatus = 'active' | 'archived' | 'inbox';
export type CardOrigin = 'seed' | 'sheets' | 'json_import' | 'automation';
export type DisplayMode = 'compact' | 'detail';
export type StudyMode = 'auto' | 'swipe' | 'quiz';
export type SwipeOutcome = 'again' | 'got_it';
export type MasteryTrend = 'new' | 'rising' | 'steady' | 'falling' | 'struggling';
export type DispatchFormat = 'learn' | 'quiz' | 'recall' | 'free_recall';

export interface ReviewMeta {
  usedHint?: boolean;
}

export interface QuizOption {
  id: string;
  phrase: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  card: Card;
  options: QuizOption[];
}

export interface Card {
  id: string;
  topic: string;
  sourceTitle: string;
  sourceUrl: string;
  timestamp: string;
  endTimestamp?: string;
  scenarioZh: string;
  clozeEn: string;
  answerPhrase: string;
  fullSentenceEn: string;
  plainEn: string;
  nuanceZh: string;
  cardType: CardType;
  language?: CardLanguage;
  status: CardStatus;
  createdAt: string;
  origin: CardOrigin;
}

export interface ReviewRecord {
  cardId: string;
  ownerId: string;
  box: number;
  streak: number;
  lapses: number;
  masteryWeight?: number;
  recentOutcomes?: SwipeOutcome[];
  fsrsStability?: number;
  fsrsDifficulty?: number;
  fsrsState?: number;
  nextReviewAt: number;
  lastReviewedAt: number;
}

export type AutomationCardCount = 'auto' | number;

export interface UserPreferences {
  ownerId: string;
  displayMode: DisplayMode;
  speechRate: number;
  onboardingSeen?: boolean;
  automationTopic?: string;
  automationBrief?: string;
  automationCardCount?: AutomationCardCount;
}

export interface InboxSourceGroup {
  title: string;
  topic: string;
  sourceUrl: string;
  cards: Card[];
}

export type AutomationQueueStatus = 'queued' | 'processing' | 'failed';

export interface AutomationQueueItem {
  id: string;
  url: string;
  title?: string;
  topic: string;
  note?: string;
  status: AutomationQueueStatus;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SourceMetadata {
  count: number;
  language: CardLanguage;
  origin: CardOrigin;
  createdAt: string;
  topic: string;
  masteryPercent?: number;
}

export interface ArchivedSourceItem extends SourceMetadata {
  title: string;
}

export interface TopicSummary {
  topic: string;
  totalCount: number;
  dueCount: number;
  masteredCount: number;
}

export interface SentenceSegment {
  text: string;
  highlighted: boolean;
}
