import { RotateCw, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CardStage, MasteryBadgeInfo } from '../domain/scaffolding';
import type { Card, DisplayMode, SwipeOutcome } from '../domain/types';
import { type SwipeFeedback, useSwipeGesture } from './hooks/useSwipeGesture';
import { masteryBadgeClass } from './masteryBadgeStyle';
import {
  SwipeCardBack,
  SwipeCardLearnFront,
  SwipeCardRecallFront,
} from './SwipeCardFaces';

function getSwipeVisuals(rightProgress: number, leftProgress: number) {
  if (rightProgress > 0) {
    return {
      borderColor: `rgba(16, 185, 129, ${0.25 + rightProgress * 0.75})`,
      boxShadow: `0 18px 42px -10px rgba(16, 185, 129, ${0.15 + rightProgress * 0.45}), 0 8px 20px -10px rgba(24, 24, 27, 0.12)`,
      washGradient:
        'linear-gradient(135deg, rgba(16, 185, 129, 0.44) 0%, rgba(52, 211, 153, 0.24) 55%, rgba(16, 185, 129, 0.08) 100%)',
    };
  }
  if (leftProgress > 0) {
    return {
      borderColor: `rgba(239, 68, 68, ${0.25 + leftProgress * 0.75})`,
      boxShadow: `0 18px 42px -10px rgba(239, 68, 68, ${0.15 + leftProgress * 0.45}), 0 8px 20px -10px rgba(24, 24, 27, 0.12)`,
      washGradient:
        'linear-gradient(225deg, rgba(239, 68, 68, 0.44) 0%, rgba(248, 113, 113, 0.24) 55%, rgba(239, 68, 68, 0.08) 100%)',
    };
  }
  return {
    borderColor: undefined as string | undefined,
    boxShadow: undefined as string | undefined,
    washGradient: 'none',
  };
}

export function SwipeCard({
  card,
  stage = 'recall',
  masteryBadge,
  displayMode,
  speechRate,
  speechSupported,
  flipped,
  bookmarked = false,
  onFlipToggle,
  onToggleStage,
  onToggleBookmark,
  onSwipe,
  onSpeak,
  onToggleSpeechRate,
  onDragFeedback,
}: {
  card: Card;
  stage?: CardStage;
  masteryBadge?: MasteryBadgeInfo;
  displayMode: DisplayMode;
  speechRate: number;
  speechSupported: boolean;
  flipped: boolean;
  bookmarked?: boolean;
  onFlipToggle: () => void;
  onToggleStage?: () => void;
  onToggleBookmark?: (cardId: string) => void;
  onSwipe: (outcome: SwipeOutcome) => void;
  onSpeak: (text: string) => void;
  onToggleSpeechRate: () => void;
  onDragFeedback?: (feedback: SwipeFeedback) => void;
}) {
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const resetKey = `${card.id}::${stage}`;

  useEffect(() => {
    setHintLevel(0);
  }, [resetKey]);

  const {
    drag,
    exiting,
    rightProgress,
    leftProgress,
    activeProgress,
    rightLocked,
    leftLocked,
    translateX,
    rotateDeg,
    handlers,
  } = useSwipeGesture({
    resetKey,
    onSwipe,
    onFlipToggle,
    onDragFeedback,
  });

  const visuals = getSwipeVisuals(rightProgress, leftProgress);

  return (
    <div
      role="region"
      aria-label="語言學習字卡"
      data-testid="flashcard-surface"
      {...handlers}
      style={{
        transform: `translate3d(${translateX}px, ${drag.y}px, 0) rotate(${rotateDeg}deg)`,
        opacity: exiting ? 0 : 1,
        borderColor: visuals.borderColor,
        boxShadow: visuals.boxShadow,
        transition: drag.active
          ? 'none'
          : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 170ms ease-out, border-color 180ms ease, box-shadow 180ms ease',
        touchAction: 'pan-y',
      }}
      className="relative flex min-h-[430px] w-full select-none flex-col justify-between overflow-hidden rounded-[28px] border-2 border-[#E7E2D8]/90 bg-white p-6 shadow-[0_14px_38px_-14px_rgba(24,24,27,0.16)] cursor-pointer dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.65)]"
    >
      {/* Progressive Full-Card Green/Red Color Wash */}
      <div
        data-testid="card-swipe-wash"
        aria-hidden="true"
        style={{
          background: visuals.washGradient,
          opacity: activeProgress > 0 ? Math.min(activeProgress * 0.9, 0.9) : 0,
        }}
        className="pointer-events-none absolute inset-0 z-10 rounded-[26px]"
      />

      {/* Swipe Direction Stamps */}
      <div
        aria-hidden="true"
        style={{
          opacity: rightProgress,
          transform: `rotate(-10deg) scale(${0.86 + rightProgress * 0.2})`,
        }}
        className={`pointer-events-none absolute top-5 left-5 z-20 rounded-xl border-2 px-3.5 py-1.5 text-sm font-extrabold tracking-wide shadow-sm transition-colors ${
          rightLocked
            ? 'border-emerald-600 bg-emerald-600 text-white'
            : 'border-emerald-600 bg-emerald-50/95 text-emerald-800 dark:bg-emerald-950/95 dark:text-emerald-200'
        }`}
      >
        理解 ✓
      </div>
      <div
        aria-hidden="true"
        style={{
          opacity: leftProgress,
          transform: `rotate(10deg) scale(${0.86 + leftProgress * 0.2})`,
        }}
        className={`pointer-events-none absolute top-5 right-5 z-20 rounded-xl border-2 px-3.5 py-1.5 text-sm font-extrabold tracking-wide shadow-sm transition-colors ${
          leftLocked
            ? 'border-red-600 bg-red-600 text-white'
            : 'border-red-500 bg-red-50/95 text-red-700 dark:bg-red-950/95 dark:text-red-200'
        }`}
      >
        相對不理解 ✕
      </div>

      {/* Card Meta Top */}
      <div className="relative z-20 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-stone-100/90 px-2.5 py-1 text-[11px] font-semibold text-stone-700 dark:bg-zinc-800 dark:text-zinc-300">
            {card.topic}
          </span>
          {!flipped && (
            <span
              className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
                stage === 'learn'
                  ? 'bg-sky-50 text-sky-700 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70'
                  : 'bg-amber-50 text-amber-800 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70'
              }`}
            >
              {stage === 'learn' ? '🌱 首次學習' : '🎯 挖空輸出'}
            </span>
          )}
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
          {!flipped && onToggleStage && (
            <button
              type="button"
              onClick={onToggleStage}
              className="shrink-0 whitespace-nowrap rounded-full border border-stone-200 bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            >
              {stage === 'learn' ? '切挖空' : '看原句'}
            </button>
          )}

          <span
            title={flipped ? '點擊翻回正面' : '點擊翻看背面'}
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-stone-200/80 bg-white/70 text-stone-400 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-400"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </span>

          {onToggleBookmark && (
            <button
              type="button"
              aria-label={bookmarked ? '取消收藏單字' : '收藏單字'}
              aria-pressed={bookmarked}
              onClick={() => onToggleBookmark(card.id)}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                bookmarked
                  ? 'border-amber-300 bg-amber-50 text-amber-500 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                  : 'border-stone-200 bg-white/80 text-stone-400 hover:text-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:text-amber-400'
              }`}
            >
              <Star
                className={`h-4 w-4 ${bookmarked ? 'fill-amber-400 text-amber-500 dark:text-amber-400' : ''}`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Card Body */}
      {flipped ? (
        <SwipeCardBack
          card={card}
          displayMode={displayMode}
          speechRate={speechRate}
          speechSupported={speechSupported}
          onSpeak={onSpeak}
          onToggleSpeechRate={onToggleSpeechRate}
        />
      ) : stage === 'learn' ? (
        <SwipeCardLearnFront
          card={card}
          speechRate={speechRate}
          speechSupported={speechSupported}
          onSpeak={onSpeak}
          onToggleSpeechRate={onToggleSpeechRate}
        />
      ) : (
        <SwipeCardRecallFront
          card={card}
          hintLevel={hintLevel}
          onSetHintLevel={setHintLevel}
        />
      )}
    </div>
  );
}
