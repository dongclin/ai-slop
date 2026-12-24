import {
  ArrowLeft,
  Flame,
  Play,
  Search,
  Star,
  Volume2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Card, CardLanguage, ReviewRecord } from '../domain/types';

type VocabFilter = 'all' | 'starred' | 'missed';

export function VocabBookView({
  cards,
  reviews,
  bookmarkedIds,
  speechSupported,
  initialLanguage = 'en',
  onBack,
  onToggleBookmark,
  onSpeak,
  onStudyStarred,
}: {
  cards: Card[];
  reviews: Map<string, ReviewRecord>;
  bookmarkedIds: Set<string>;
  speechSupported: boolean;
  initialLanguage?: CardLanguage;
  onBack: () => void;
  onToggleBookmark: (cardId: string) => void;
  onSpeak: (text: string) => void;
  onStudyStarred: () => void;
}) {
  const [language, setLanguage] = useState<CardLanguage>(initialLanguage);
  const [filter, setFilter] = useState<VocabFilter>('all');
  const [selectedTopic, setSelectedTopic] = useState<string>('ALL');
  const [selectedSource, setSelectedSource] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const langCards = useMemo(
    () => cards.filter((c) => (c.language === 'ja' ? 'ja' : 'en') === language),
    [cards, language]
  );

  const topics = useMemo(
    () => Array.from(new Set(langCards.map((c) => c.topic))).sort(),
    [langCards]
  );

  const sources = useMemo(
    () =>
      Array.from(
        new Set(
          langCards
            .filter((c) => selectedTopic === 'ALL' || c.topic === selectedTopic)
            .map((c) => c.sourceTitle)
        )
      ),
    [langCards, selectedTopic]
  );

  const starredCount = useMemo(
    () => langCards.filter((c) => bookmarkedIds.has(c.id)).length,
    [langCards, bookmarkedIds]
  );

  const missedCount = useMemo(
    () => langCards.filter((c) => (reviews.get(c.id)?.lapses ?? 0) > 0).length,
    [langCards, reviews]
  );

  const visibleCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return langCards.filter((card) => {
      if (selectedTopic !== 'ALL' && card.topic !== selectedTopic) return false;
      if (selectedSource !== 'ALL' && card.sourceTitle !== selectedSource) return false;
      if (filter === 'starred' && !bookmarkedIds.has(card.id)) return false;
      if (filter === 'missed' && (reviews.get(card.id)?.lapses ?? 0) === 0) {
        return false;
      }
      if (!q) return true;
      return (
        card.answerPhrase.toLowerCase().includes(q) ||
        card.fullSentenceEn.toLowerCase().includes(q) ||
        card.scenarioZh.toLowerCase().includes(q) ||
        card.nuanceZh.toLowerCase().includes(q) ||
        card.topic.toLowerCase().includes(q) ||
        card.sourceTitle.toLowerCase().includes(q)
      );
    });
  }, [langCards, selectedTopic, selectedSource, bookmarkedIds, filter, query, reviews]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 safe-top safe-bottom">
      <header className="flex items-center justify-between gap-2 pb-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="返回首頁"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-zinc-700 shadow-2xs hover:bg-stone-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="text-center">
          <h1 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100">我的單字本</h1>
          <p className="text-[11px] text-stone-500 dark:text-zinc-400">
            共 {langCards.length} 則表達・已收藏 {starredCount}
          </p>
        </div>

        <div className="w-10" />
      </header>

      {/* Language Switcher (English vs Japanese) */}
      <div
        role="group"
        aria-label="單字本語言切換"
        className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-200/70 p-1 text-xs font-semibold dark:bg-zinc-900 dark:ring-1 dark:ring-zinc-800"
      >
        {(
          [
            { value: 'en', label: '🇺🇸 英文' },
            { value: 'ja', label: '🇯🇵 日文' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={language === opt.value}
            onClick={() => {
              setLanguage(opt.value);
              setSelectedTopic('ALL');
              setSelectedSource('ALL');
            }}
            className={`rounded-xl py-1.5 transition ${
              language === opt.value
                ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-stone-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Topic & Source Dropdown Filters */}
      {(topics.length > 0 || sources.length > 0) && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <select
            aria-label="依領域篩選"
            value={selectedTopic}
            onChange={(e) => {
              setSelectedTopic(e.target.value);
              setSelectedSource('ALL');
            }}
            className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-800 outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-500"
          >
            <option value="ALL">全部領域</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="依教材篩選"
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-800 outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-500"
          >
            <option value="ALL">全部教材</option>
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Search */}
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400 dark:text-zinc-500" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜尋單字、中文情境、領域或教材..."
          className="w-full rounded-2xl border border-stone-200 bg-white py-2.5 pr-4 pl-10 text-sm text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500"
        />
      </div>

      {/* Filter Pills */}
      <div className="mb-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === 'all'
              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
              : 'border border-stone-200 bg-white text-stone-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
          }`}
        >
          全部 ({langCards.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('starred')}
          className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === 'starred'
              ? 'bg-amber-500 text-white'
              : 'border border-stone-200 bg-white text-stone-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
          }`}
        >
          <Star className="h-3.5 w-3.5" />
          已收藏 ({starredCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter('missed')}
          className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === 'missed'
              ? 'bg-red-600 text-white'
              : 'border border-stone-200 bg-white text-stone-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          常錯詞彙 ({missedCount})
        </button>
      </div>

      {/* Study Starred Quick Action */}
      {filter === 'starred' && starredCount > 0 && (
        <button
          type="button"
          onClick={onStudyStarred}
          className="mb-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          只刷收藏單字 ({starredCount})
        </button>
      )}

      {/* List */}
      <div className="space-y-3">
        {visibleCards.length === 0 ? (
          <div className="rounded-3xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            {filter === 'starred'
              ? '還沒收藏任何單字，刷卡時點右上角 ⭐ 即可收進這裡！'
              : filter === 'missed'
                ? '目前沒有常錯詞彙，表現很棒！'
                : '找不到符合搜尋條件的單字。'}
          </div>
        ) : (
          visibleCards.map((card) => {
            const starred = bookmarkedIds.has(card.id);
            const lapses = reviews.get(card.id)?.lapses ?? 0;

            return (
              <article
                key={card.id}
                className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg bg-[#EEF3FA] px-2.5 py-1 text-sm font-bold text-[#1E3A5F] dark:bg-sky-950/80 dark:text-sky-200">
                        {card.answerPhrase}
                      </span>
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {card.topic}
                      </span>
                      {lapses > 0 && (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:bg-red-950/60 dark:text-red-300">
                          錯 {lapses} 次
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {card.scenarioZh}
                    </p>
                  </div>

                  <button
                    type="button"
                    aria-label={starred ? '取消收藏單字' : '收藏單字'}
                    onClick={() => onToggleBookmark(card.id)}
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
                      starred
                        ? 'border-amber-300 bg-amber-50 text-amber-500 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                        : 'border-stone-200 bg-white text-stone-400 hover:text-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-amber-400'
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${starred ? 'fill-amber-400 text-amber-500 dark:text-amber-400' : ''}`}
                    />
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-stone-700 dark:text-zinc-300">
                  {card.fullSentenceEn}
                </p>

                {card.nuanceZh && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500 dark:text-zinc-400">
                    💡 {card.nuanceZh}
                  </p>
                )}

                <div className="mt-3 flex items-center gap-2">
                  {speechSupported && (
                    <button
                      type="button"
                      onClick={() => onSpeak(card.fullSentenceEn)}
                      className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-stone-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      <Volume2 className="h-3 w-3" />
                      發音
                    </button>
                  )}

                  {card.sourceUrl && (
                    <a
                      href={card.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60"
                    >
                      <Play className="h-2.5 w-2.5 fill-current" />
                      {card.timestamp ? `原片 ${card.timestamp}` : '觀看原片'}
                    </a>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
