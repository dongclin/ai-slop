import { useMemo } from 'react';
import { deriveMasteryWeight } from '../../domain/scaffolding';
import type {
  ArchivedSourceItem,
  Card,
  CardLanguage,
  InboxSourceGroup,
  ReviewRecord,
  SourceMetadata,
  TopicSummary,
} from '../../domain/types';
import type { ReviewScheduler } from '../../scheduler/interface';

function cardLanguage(card: Card): CardLanguage {
  return card.language === 'ja' ? 'ja' : 'en';
}

function normalizeDate(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  return trimmed.length >= 10 ? trimmed.slice(0, 10) : trimmed;
}

export function useDeckSelectors({
  cards,
  reviews,
  activeTopic,
  activeSource,
  nowTick,
  scheduler,
}: {
  cards: Card[];
  reviews: Map<string, ReviewRecord>;
  activeTopic: string;
  activeSource: string;
  nowTick: number;
  scheduler: ReviewScheduler;
}) {
  const languageFilteredCards = cards;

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
    return Array.from(map.values()).sort(
      (a, b) => b.dueCount - a.dueCount || a.topic.localeCompare(b.topic)
    );
  }, [languageFilteredCards, reviews, nowTick]);

  const sourceMetadata = useMemo(() => {
    const acc = new Map<string, SourceMetadata & { masterySum: number }>();
    for (const card of cards) {
      if (card.status !== 'active') continue;
      const date = normalizeDate(card.createdAt);
      const weight = deriveMasteryWeight(reviews.get(card.id));
      const prev = acc.get(card.sourceTitle);
      if (prev) {
        prev.count += 1;
        prev.masterySum += weight;
        if (date && date > prev.createdAt) {
          prev.createdAt = date;
        }
        if (card.origin === 'automation') {
          prev.origin = 'automation';
        }
      } else {
        acc.set(card.sourceTitle, {
          count: 1,
          language: cardLanguage(card),
          origin: card.origin,
          createdAt: date,
          topic: card.topic,
          masterySum: weight,
        });
      }
    }
    const map = new Map<string, SourceMetadata>();
    for (const [title, entry] of acc.entries()) {
      map.set(title, {
        count: entry.count,
        language: entry.language,
        origin: entry.origin,
        createdAt: entry.createdAt,
        topic: entry.topic,
        masteryPercent: Math.round(entry.masterySum / entry.count),
      });
    }
    return map;
  }, [cards, reviews]);

  const sourceTitles = useMemo<string[]>(() => {
    const set = new Set<string>();
    for (const card of languageFilteredCards) {
      if (card.status !== 'active') continue;
      if (activeTopic !== 'ALL' && card.topic !== activeTopic) continue;
      set.add(card.sourceTitle);
    }
    return Array.from(set).sort((a, b) => {
      const dateA = sourceMetadata.get(a)?.createdAt ?? '';
      const dateB = sourceMetadata.get(b)?.createdAt ?? '';
      return dateB.localeCompare(dateA) || a.localeCompare(b);
    });
  }, [languageFilteredCards, activeTopic, sourceMetadata]);

  const archivedSources = useMemo<ArchivedSourceItem[]>(() => {
    const acc = new Map<string, ArchivedSourceItem & { masterySum: number }>();
    for (const card of cards) {
      if (card.status !== 'archived') {
        continue;
      }
      const date = normalizeDate(card.createdAt);
      const weight = deriveMasteryWeight(reviews.get(card.id));
      const existing = acc.get(card.sourceTitle);
      if (existing) {
        existing.count += 1;
        existing.masterySum += weight;
        if (date && date > existing.createdAt) {
          existing.createdAt = date;
        }
        if (card.origin === 'automation') {
          existing.origin = 'automation';
        }
      } else {
        acc.set(card.sourceTitle, {
          title: card.sourceTitle,
          count: 1,
          language: cardLanguage(card),
          origin: card.origin,
          createdAt: date,
          topic: card.topic,
          masterySum: weight,
        });
      }
    }
    return Array.from(acc.values())
      .map(({ masterySum, ...item }) => ({
        ...item,
        masteryPercent: Math.round(masterySum / item.count),
      }))
      .sort(
        (a, b) => b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title)
      );
  }, [cards, reviews]);

  const inboxSources = useMemo<InboxSourceGroup[]>(() => {
    const map = new Map<string, InboxSourceGroup & { latestDate: string }>();
    for (const card of cards) {
      if (card.status !== 'inbox') continue;
      const date = normalizeDate(card.createdAt);
      const existing = map.get(card.sourceTitle);
      if (existing) {
        existing.cards.push(card);
        if (!existing.sourceUrl && card.sourceUrl) {
          existing.sourceUrl = card.sourceUrl;
        }
        if (date && date > existing.latestDate) {
          existing.latestDate = date;
        }
      } else {
        map.set(card.sourceTitle, {
          title: card.sourceTitle,
          topic: card.topic,
          sourceUrl: card.sourceUrl,
          cards: [card],
          latestDate: date,
        });
      }
    }
    return Array.from(map.values())
      .sort(
        (a, b) =>
          b.latestDate.localeCompare(a.latestDate) || a.title.localeCompare(b.title)
      )
      .map(({ latestDate: _ignored, ...group }) => group);
  }, [cards]);

  const dueCountForSelection = useMemo(() => {
    return scheduler.buildSessionQueue(languageFilteredCards, reviews, nowTick, {
      topic: activeTopic,
      sourceTitle: activeSource,
      dueOnly: true,
    }).length;
  }, [scheduler, languageFilteredCards, reviews, activeTopic, activeSource, nowTick]);

  return {
    languageFilteredCards,
    topicSummaries,
    sourceTitles,
    sourceMetadata,
    archivedSources,
    inboxSources,
    dueCountForSelection,
  };
}
