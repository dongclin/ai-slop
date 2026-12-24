import { useMemo } from 'react';
import type {
  Card,
  CardLanguage,
  ReviewRecord,
  TopicSummary,
} from '../../domain/types';
import type { ReviewScheduler } from '../../scheduler/interface';

function cardLanguage(card: Card): CardLanguage {
  return card.language === 'ja' ? 'ja' : 'en';
}

export function useDeckSelectors({
  cards,
  reviews,
  activeLanguage,
  activeTopic,
  activeSource,
  nowTick,
  spreadsheetId,
  scheduler,
}: {
  cards: Card[];
  reviews: Map<string, ReviewRecord>;
  activeLanguage: CardLanguage;
  activeTopic: string;
  activeSource: string;
  nowTick: number;
  spreadsheetId: string;
  scheduler: ReviewScheduler;
}) {
  const languageFilteredCards = useMemo(
    () => cards.filter((card) => cardLanguage(card) === activeLanguage),
    [cards, activeLanguage]
  );

  const topicSummaries = useMemo<TopicSummary[]>(() => {
    const map = new Map<string, TopicSummary>();
    for (const card of languageFilteredCards) {
      if (card.status !== 'active') continue;
      const entry = map.get(card.topic) ?? {
        topic: card.topic,
        totalCount: 0,
        dueCount: 0,
        masteredCount: 0,
      };
      entry.totalCount += 1;
      const rev = reviews.get(card.id);
      if (!rev || rev.nextReviewAt <= nowTick) {
        entry.dueCount += 1;
      } else if (rev.box >= 2) {
        entry.masteredCount += 1;
      }
      map.set(card.topic, entry);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.topic.localeCompare(b.topic)
    );
  }, [languageFilteredCards, reviews, nowTick]);

  const sourceTitles = useMemo<string[]>(() => {
    const set = new Set<string>();
    for (const card of languageFilteredCards) {
      if (card.status !== 'active') continue;
      if (activeTopic !== 'ALL' && card.topic !== activeTopic) continue;
      set.add(card.sourceTitle);
    }
    return Array.from(set);
  }, [languageFilteredCards, activeTopic]);

  const sourceMetadata = useMemo(() => {
    const map = new Map<string, { count: number; language: CardLanguage }>();
    for (const card of cards) {
      if (card.status !== 'active') continue;
      const prev = map.get(card.sourceTitle);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(card.sourceTitle, { count: 1, language: cardLanguage(card) });
      }
    }
    return map;
  }, [cards]);

  const archivedSources = useMemo(() => {
    const map = new Map<string, { title: string; count: number; language: CardLanguage }>();
    for (const card of cards) {
      if (card.status !== 'archived' || cardLanguage(card) !== activeLanguage) {
        continue;
      }
      const existing = map.get(card.sourceTitle);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(card.sourceTitle, {
          title: card.sourceTitle,
          count: 1,
          language: activeLanguage,
        });
      }
    }
    return Array.from(map.values());
  }, [cards, activeLanguage]);

  const dueCountForSelection = useMemo(() => {
    return scheduler.buildSessionQueue(languageFilteredCards, reviews, nowTick, {
      topic: activeTopic,
      sourceTitle: activeSource,
      dueOnly: true,
    }).length;
  }, [scheduler, languageFilteredCards, reviews, activeTopic, activeSource, nowTick]);

  const spreadsheetUrl = useMemo(() => {
    const id = spreadsheetId.trim();
    if (!id) return null;
    return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;
  }, [spreadsheetId]);

  return {
    languageFilteredCards,
    topicSummaries,
    sourceTitles,
    sourceMetadata,
    archivedSources,
    dueCountForSelection,
    spreadsheetUrl,
  };
}
