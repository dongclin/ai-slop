import {
  ArrowLeft,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  formatMasteryBadge,
  resolveCardStage,
  resolveDispatchFormat,
  type CardStage,
} from '../domain/scaffolding';
import type {
  Card,
  DispatchFormat,
  DisplayMode,
  ReviewMeta,
  ReviewRecord,
  StudyMode,
  SwipeOutcome,
} from '../domain/types';
import { ModeToggle } from './ModeToggle';
import { QuizCard } from './QuizCard';
import { SwipeCard } from './SwipeCard';

export function StudyView({
  queue,
  allCards = [],
  reviews,
  turnNonce = 0,
  completedCount,
  totalCount,
  displayMode,
  studyMode = 'swipe',
  speechRate,
  speechSupported,
  canUndo,
  undoToast = null,
  bookmarkedIds = new Set<string>(),
  errorMessage = null,
  needsExternalSignInUrl = null,
  onBack,
  onToggleDisplayMode,
  onToggleStudyMode,
  onToggleSpeechRate,
  onToggleBookmark,
  onSwipe,
  onUndo,
  onSpeak,
  onRestart,
}: {
  queue: Card[];
  allCards?: Card[];
  reviews?: Map<string, ReviewRecord>;
  turnNonce?: number;
  completedCount: number;
  totalCount: number;
  displayMode: DisplayMode;
  studyMode?: StudyMode;
  speechRate: number;
  speechSupported: boolean;
  canUndo: boolean;
  undoToast?: string | null;
  bookmarkedIds?: Set<string>;
  errorMessage?: string | null;
  needsExternalSignInUrl?: string | null;
  onBack: () => void;
  onToggleDisplayMode: (mode: DisplayMode) => void;
  onToggleStudyMode?: (mode: StudyMode) => void;
  onToggleSpeechRate: () => void;
  onToggleBookmark?: (cardId: string) => void;
  onSwipe: (outcome: SwipeOutcome, format?: DispatchFormat, meta?: ReviewMeta) => void;
  onUndo: () => void;
  onSpeak: (text: string) => void;
  onRestart: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [manualStage, setManualStage] = useState<CardStage | null>(null);
  const [usedHint, setUsedHint] = useState(false);
  const [dragFeedback, setDragFeedback] = useState<{
    direction: 'left' | 'right' | 'none';
    intensity: number;
  }>({ direction: 'none', intensity: 0 });

  const currentCard = queue[0];
  const nextCard = queue[1];
  const quizPool = allCards.length > 0 ? allCards : queue;

  const currentReview =
    currentCard && reviews ? reviews.get(currentCard.id) : undefined;
  const masteryBadge =
    currentCard && reviews ? formatMasteryBadge(currentReview) : undefined;

  const activeFormat: DispatchFormat = (() => {
    if (studyMode === 'quiz') return 'quiz';
    if (manualStage) return manualStage;
    if (studyMode === 'auto') {
      return currentCard && reviews
        ? resolveDispatchFormat(currentReview)
        : 'recall';
    }
    return currentCard && reviews
      ? resolveCardStage(currentReview, 'auto')
      : 'recall';
  })();

  const isQuizSurface = activeFormat === 'quiz';
  const activeStage: CardStage =
    activeFormat === 'learn'
      ? 'learn'
      : activeFormat === 'free_recall'
        ? 'free_recall'
        : 'recall';

  const emitSwipe = useCallback(
    (outcome: SwipeOutcome, format: DispatchFormat) => {
      if (usedHint) {
        onSwipe(outcome, format, { usedHint: true });
      } else {
        onSwipe(outcome, format);
      }
    },
    [onSwipe, usedHint]
  );

  useEffect(() => {
    setFlipped(false);
    setManualStage(null);
    setUsedHint(false);
    setDragFeedback({ direction: 'none', intensity: 0 });
  }, [currentCard?.id, queue.length, turnNonce, studyMode]);

  const handleDragFeedback = useCallback(
    (fb: { direction: 'left' | 'right' | 'none'; intensity: number }) => {
      setDragFeedback(fb);
    },
    []
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentCard || e.repeat) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!isQuizSurface) {
        if (e.code === 'Space') {
          e.preventDefault();
          setFlipped((f) => !f);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          emitSwipe('again', activeFormat);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          emitSwipe('got_it', activeFormat);
        }
      }
      if ((e.key === 'z' || e.key === 'Z') && canUndo) {
        e.preventDefault();
        onUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFormat, canUndo, currentCard, emitSwipe, isQuizSurface, onUndo]);

  const progressPct =
    totalCount > 0
      ? Math.min(Math.round((completedCount / totalCount) * 100), 100)
      : 100;

  const glowStyle =
    dragFeedback.direction === 'right'
      ? {
          background: `linear-gradient(to left, rgba(16, 185, 129, ${
            dragFeedback.intensity * 0.44
          }) 0%, rgba(16, 185, 129, ${dragFeedback.intensity * 0.16}) 55%, transparent 100%)`,
        }
      : dragFeedback.direction === 'left'
        ? {
            background: `linear-gradient(to right, rgba(239, 68, 68, ${
              dragFeedback.intensity * 0.44
            }) 0%, rgba(239, 68, 68, ${dragFeedback.intensity * 0.16}) 55%, transparent 100%)`,
          }
        : undefined;

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 safe-top safe-bottom">
      {/* Dynamic Progressive Green (Right = 理解) / Red (Left = 相對不理解) Ambient Backdrop */}
      <div
        data-testid="swipe-glow-overlay"
        data-swipe-feedback={dragFeedback.direction}
        data-swipe-intensity={dragFeedback.intensity.toFixed(2)}
        aria-hidden="true"
        style={glowStyle}
        className="pointer-events-none fixed inset-0 z-0"
      />

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="返回首頁"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-zinc-700 shadow-2xs transition hover:bg-stone-50 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="復原上一張"
            title="復原上一張"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 shadow-2xs transition hover:bg-stone-50 active:scale-95 disabled:opacity-30 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Undo2 className="h-4 w-4" />
          </button>
        </div>

        {onToggleStudyMode ? (
          <div
            role="group"
            aria-label="練習方式切換"
            className="inline-flex rounded-full border border-stone-300/80 bg-stone-200/70 p-0.5 text-[11px] font-semibold dark:border-zinc-800 dark:bg-zinc-900"
          >
            <button
              type="button"
              aria-pressed={studyMode === 'auto'}
              onClick={() => onToggleStudyMode('auto')}
              className={`rounded-full px-2.5 py-1 transition ${
                studyMode === 'auto'
                  ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              智慧
            </button>
            <button
              type="button"
              aria-pressed={studyMode === 'swipe'}
              onClick={() => onToggleStudyMode('swipe')}
              className={`rounded-full px-2.5 py-1 transition ${
                studyMode === 'swipe'
                  ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              滑卡
            </button>
            <button
              type="button"
              aria-pressed={studyMode === 'quiz'}
              onClick={() => onToggleStudyMode('quiz')}
              className={`rounded-full px-2.5 py-1 transition ${
                studyMode === 'quiz'
                  ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              選擇題
            </button>
          </div>
        ) : (
          <p className="text-xs font-semibold text-stone-500 dark:text-zinc-400">
            {completedCount} / {totalCount} 已完成
          </p>
        )}

        <ModeToggle mode={displayMode} onChange={onToggleDisplayMode} />
      </header>

      {/* Progress Row */}
      <div className="relative z-10 mb-3 flex items-center gap-2.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-200/90 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <span className="shrink-0 text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
          {completedCount}/{totalCount}
        </span>
      </div>

      {/* Inline Alert Banner (Auth fallback / Sync errors) */}
      {errorMessage && (
        <div
          role="alert"
          className="relative z-10 mb-3 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-800 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-200"
        >
          <p>{errorMessage}</p>
          {needsExternalSignInUrl && (
            <a
              href={needsExternalSignInUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 font-bold text-red-900 underline dark:text-red-100"
            >
              Open in Browser to Sign In
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Card Stack Stage */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center">
        {currentCard ? (
          isQuizSurface ? (
            <QuizCard
              key={`${currentCard.id}-${turnNonce}-quiz`}
              card={currentCard}
              pool={quizPool}
              masteryBadge={masteryBadge}
              displayMode={displayMode}
              speechRate={speechRate}
              speechSupported={speechSupported}
              bookmarked={bookmarkedIds.has(currentCard.id)}
              onToggleBookmark={onToggleBookmark}
              onComplete={(outcome) => onSwipe(outcome, 'quiz')}
              onSpeak={onSpeak}
              onToggleSpeechRate={onToggleSpeechRate}
            />
          ) : (
            <div className="relative w-full">
              {nextCard && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 top-3 -bottom-2 rounded-[28px] border border-stone-200/70 bg-stone-100/80 shadow-xs dark:border-zinc-800/80 dark:bg-zinc-900/60"
                />
              )}
              <SwipeCard
                key={`${currentCard.id}-${turnNonce}`}
                card={currentCard}
                stage={activeStage}
                masteryBadge={masteryBadge}
                displayMode={displayMode}
                speechRate={speechRate}
                speechSupported={speechSupported}
                flipped={flipped}
                bookmarked={bookmarkedIds.has(currentCard.id)}
                onFlipToggle={() => setFlipped((f) => !f)}
                onToggleStage={() =>
                  setManualStage((prev) => {
                    const current = prev ?? activeStage;
                    if (current !== 'learn') {
                      setUsedHint(true);
                      return 'learn';
                    }
                    return 'recall';
                  })
                }
                onToggleBookmark={onToggleBookmark}
                onHintUsed={() => setUsedHint(true)}
                onSwipe={(outcome) => emitSwipe(outcome, activeStage)}
                onSpeak={onSpeak}
                onToggleSpeechRate={onToggleSpeechRate}
                onDragFeedback={handleDragFeedback}
              />
            </div>
          )
        ) : (
          <div className="flex w-full flex-col items-center rounded-[28px] border border-stone-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">這輪刷完了！</h2>
            <p className="mt-2 text-sm text-stone-600 dark:text-zinc-400">
              複習排程已更新
            </p>
            <div className="mt-6 flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <RotateCcw className="h-4 w-4" />
                再刷一輪
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex w-full items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 px-5 py-3 text-sm font-semibold text-zinc-700 transition hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                回首頁
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Whisper-light Gesture Cue (No Cluttered Bottom Buttons) */}
      {currentCard && !isQuizSurface && (
        <footer
          className={`relative z-10 mt-4 pb-1 text-center text-[11px] font-medium text-stone-400 transition-opacity duration-200 dark:text-zinc-500 ${
            undoToast && canUndo ? 'opacity-0' : 'opacity-100'
          }`}
        >
          ← 不熟 · 翻面 · 熟悉 →
        </footer>
      )}

      {/* Compact Translucent Bottom Undo Pill (thumb zone, zero layout shift, zero card collision) */}
      {undoToast && canUndo && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <div
            role="status"
            className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-zinc-900/70 px-3.5 py-1.5 text-xs text-zinc-100 shadow-lg backdrop-blur-md dark:border-zinc-700/70 dark:bg-zinc-800/70"
          >
            <span className="font-medium">{undoToast}</span>
            <span aria-hidden="true" className="h-3 w-px bg-white/20" />
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1 font-bold text-amber-300 transition hover:text-amber-200 active:scale-95"
            >
              <Undo2 className="h-3 w-3" />
              復原
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
