import {
  ArrowRight,
  CheckCircle2,
  Star,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  extractPrimaryPhrase,
  formatQuizClozeDisplay,
  splitHighlightedSentence,
} from '../domain/cloze';
import type { MasteryBadgeInfo } from '../domain/scaffolding';
import type { Card, DisplayMode, SwipeOutcome } from '../domain/types';
import { generateQuizQuestion } from '../quiz/generator';
import { masteryBadgeClass } from './masteryBadgeStyle';
import { YouTubeClipControl } from './YouTubeClipPlayer';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function QuizCard({
  card,
  pool,
  masteryBadge,
  displayMode,
  speechRate,
  speechSupported,
  bookmarked,
  onToggleBookmark,
  onComplete,
  onSpeak,
  onToggleSpeechRate,
}: {
  card: Card;
  pool: Card[];
  masteryBadge?: MasteryBadgeInfo;
  displayMode: DisplayMode;
  speechRate: number;
  speechSupported: boolean;
  bookmarked: boolean;
  onToggleBookmark?: (cardId: string) => void;
  onComplete: (outcome: SwipeOutcome) => void;
  onSpeak: (text: string) => void;
  onToggleSpeechRate: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const question = useMemo(
    () => generateQuizQuestion(card, pool),
    [card, pool]
  );

  useEffect(() => {
    setSelectedId(null);
  }, [card.id]);

  const selectedOption = question.options.find((o) => o.id === selectedId);
  const answered = selectedOption !== undefined;
  const isCorrect = selectedOption?.isCorrect === true;

  const primaryPhrase = extractPrimaryPhrase(card.answerPhrase);
  const clozeText = formatQuizClozeDisplay(
    card.clozeEn,
    card.fullSentenceEn,
    primaryPhrase
  );
  const segments = splitHighlightedSentence(
    card.fullSentenceEn,
    primaryPhrase
  );

  return (
    <div className="flex min-h-[440px] w-full flex-col justify-between rounded-[28px] border border-stone-200/90 bg-white p-5 shadow-[0_14px_38px_-14px_rgba(24,24,27,0.16)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.65)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/70">
            🧩 {card.topic} · 四選一
          </span>
          {masteryBadge && (
            <span
              className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${masteryBadgeClass(
                masteryBadge.trend
              )}`}
            >
              {masteryBadge.label}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleBookmark && (
            <button
              type="button"
              aria-label={bookmarked ? '取消收藏單字' : '收藏單字'}
              aria-pressed={bookmarked}
              onClick={() => onToggleBookmark(card.id)}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                bookmarked
                  ? 'border-amber-300 bg-amber-50 text-amber-500 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                  : 'border-stone-200 bg-white text-stone-400 hover:text-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-amber-400'
              }`}
            >
              <Star
                className={`h-4 w-4 ${bookmarked ? 'fill-amber-400 text-amber-500 dark:text-amber-400' : ''}`}
              />
            </button>
          )}
        </div>
      </div>

      {card.sourceUrl && (
        <div className="mt-2.5">
          <YouTubeClipControl
            sourceUrl={card.sourceUrl}
            timestamp={card.timestamp}
            endTimestamp={card.endTimestamp}
            compact={true}
          />
        </div>
      )}

      {/* Prompt (方案 A: target-language sentence as visual hero, subtle context cue) */}
      <div className="my-4 space-y-2.5">
        <div className="rounded-2xl border border-stone-200/80 bg-[#FAF9F5] p-4 text-[16px] leading-relaxed font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-100">
          {answered
            ? segments.map((seg, idx) =>
                seg.highlighted ? (
                  <mark
                    key={idx}
                    className="rounded bg-emerald-100 px-1 py-0.5 font-bold text-emerald-950 dark:bg-emerald-500/25 dark:text-emerald-200"
                  >
                    {seg.text}
                  </mark>
                ) : (
                  <span key={idx}>{seg.text}</span>
                )
              )
            : clozeText}
        </div>

        <p className="flex items-start gap-1.5 px-1 text-xs leading-relaxed text-stone-500 dark:text-zinc-400">
          <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 dark:bg-zinc-800 dark:text-zinc-300">
            語境
          </span>
          <span>{card.scenarioZh}</span>
        </p>
      </div>

      {/* Options */}
      <div className="space-y-2">
        {question.options.map((opt, idx) => {
          const isPicked = selectedId === opt.id;
          let toneClass =
            'border-stone-200 bg-white text-zinc-900 hover:border-zinc-400 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-100 dark:hover:border-zinc-500 dark:hover:bg-zinc-800';
          if (answered) {
            if (opt.isCorrect) {
              toneClass =
                'border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-400 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200 dark:ring-emerald-600';
            } else if (isPicked) {
              toneClass =
                'border-red-400 bg-red-50 text-red-900 ring-1 ring-red-300 dark:border-red-600 dark:bg-red-950/60 dark:text-red-200 dark:ring-red-700';
            } else {
              toneClass =
                'border-stone-100 bg-stone-50/70 text-stone-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-600';
            }
          }

          return (
            <button
              key={opt.id}
              type="button"
              data-testid="quiz-option"
              disabled={answered}
              onClick={() => setSelectedId(opt.id)}
              className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left text-sm font-semibold transition active:scale-[0.99] ${toneClass}`}
            >
              <span className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-100 text-xs font-bold text-stone-600 dark:bg-zinc-700/80 dark:text-zinc-300">
                  {OPTION_LETTERS[idx] ?? idx + 1}
                </span>
                <span>{opt.phrase}</span>
              </span>
              {answered && opt.isCorrect && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
              {answered && isPicked && !opt.isCorrect && (
                <XCircle className="h-4 w-4 shrink-0 text-red-500 dark:text-red-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* Post-Answer Feedback, Audio/Short Link & Detail Info */}
      {answered && (
        <div className="mt-4 space-y-3 border-t border-stone-200/80 pt-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold ${
                isCorrect
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {isCorrect ? '✓ 答對了！這句記下來' : '✕ 差一點，已標記稍後再考'}
            </span>

            <div className="flex items-center gap-1.5">
              {speechSupported && (
                <>
                  <button
                    type="button"
                    onClick={() => onSpeak(card.fullSentenceEn)}
                    className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    朗讀
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSpeechRate}
                    className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    {speechRate === 0.85 ? '0.85x' : '1.0x'}
                  </button>
                </>
              )}
            </div>
          </div>

          {displayMode === 'detail' && (card.plainEn || card.nuanceZh) && (
            <div className="rounded-xl bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-zinc-800 dark:bg-amber-950/35 dark:text-zinc-200">
              {card.plainEn && (
                <p className="text-stone-500 dark:text-zinc-400">
                  一般講法：<span className="line-through">{card.plainEn}</span>
                </p>
              )}
              {card.nuanceZh && <p className="mt-1">{card.nuanceZh}</p>}
            </div>
          )}

          <button
            type="button"
            onClick={() => onComplete(isCorrect ? 'got_it' : 'again')}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-2xl py-3 text-sm font-bold text-white transition active:scale-[0.98] ${
              isCorrect
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
            }`}
          >
            下一題
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
