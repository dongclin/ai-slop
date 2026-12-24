export type CardType = 'term' | 'metaphor' | 'frame';
export type CardLanguage = 'en' | 'ja';
export type CardStatus = 'active' | 'archived';
export type CardOrigin = 'seed' | 'sheets' | 'json_import';
export type DisplayMode = 'compact' | 'detail';
export type StudyMode = 'auto' | 'swipe' | 'quiz';
export type SwipeOutcome = 'again' | 'got_it';
export type MasteryTrend = 'new' | 'rising' | 'steady' | 'falling' | 'struggling';
export type DispatchFormat = 'learn' | 'quiz' | 'recall';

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
  nextReviewAt: number;
  lastReviewedAt: number;
}

export interface UserPreferences {
  ownerId: string;
  displayMode: DisplayMode;
  speechRate: number;
  spreadsheetId: string;
  lastSyncedAt: number | null;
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

export interface IngestQuotaStatus {
  weeklyUsed: number;
  weeklyLimit: number;
  monthlyVideos: number;
  monthlyMaxVideos: number;
  monthlyUsd: number;
  monthlyMaxUsd: number;
  monthlyBlocked: boolean;
}

export interface YouTubeIngestRequest {
  youtubeUrl: string;
  transcriptText?: string;
  cardCount?: number;
  topicHint?: string;
  language?: CardLanguage;
  allowDirectVideo?: boolean;
}

export interface YouTubeIngestResponse {
  topic: string;
  sourceTitle: string;
  language?: CardLanguage;
  count: number;
  cards: Card[];
  quota: IngestQuotaStatus;
}
