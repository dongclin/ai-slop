import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpeechService } from '../../audio/interface';
import type {
  Card,
  DispatchFormat,
  ReviewMeta,
  ReviewRecord,
  StudyMode,
  SwipeOutcome,
} from '../../domain/types';
import type { ReviewScheduler } from '../../scheduler/interface';
import { auth } from '../../services/firebase';
import type { ProgressRepository } from '../../storage/interface';
import { formatUserError, type UndoSnapshot } from './helpers';

export function useStudySession({
  cards,
  languageFilteredCards,
  reviews,
  bookmarkedIds,
  activeTopic,
  activeSource,
  sessionLimit,
  speechRate,
  scheduler,
  speech,
  progressRepo,
  setReviews,
  setStudyMode,
  setNowTick,
  setView,
  setErrorMessage,
}: {
  cards: Card[];
  languageFilteredCards: Card[];
  reviews: Map<string, ReviewRecord>;
  bookmarkedIds: Set<string>;
  activeTopic: string;
  activeSource: string;
  sessionLimit: number;
  speechRate: number;
  scheduler: ReviewScheduler;
  speech: SpeechService;
  progressRepo: ProgressRepository;
  setReviews: React.Dispatch<React.SetStateAction<Map<string, ReviewRecord>>>;
  setStudyMode: React.Dispatch<React.SetStateAction<StudyMode>>;
  setNowTick: React.Dispatch<React.SetStateAction<number>>;
  setView: React.Dispatch<React.SetStateAction<'home' | 'study' | 'vocab'>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const [sessionQueue, setSessionQueue] = useState<Card[]>([]);
  const [turnNonce, setTurnNonce] = useState(0);
  const [sessionCompleted, setSessionCompleted] = useState(0);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [undoToast, setUndoToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const cardWriteChainRef = useRef<Map<string, Promise<void>>>(new Map());

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const resetSession = useCallback(() => {
    setSessionQueue([]);
    setUndoStack([]);
    setUndoToast(null);
  }, []);

  const enqueueCardWrite = useCallback(
    (cardId: string, task: () => Promise<void>): Promise<void> => {
      const prev = cardWriteChainRef.current.get(cardId) ?? Promise.resolve();
      const next = prev.catch(() => undefined).then(task);
      cardWriteChainRef.current.set(cardId, next);
      void next.finally(() => {
        if (cardWriteChainRef.current.get(cardId) === next) {
          cardWriteChainRef.current.delete(cardId);
        }
      });
      return next;
    },
    []
  );

  const showUndoToast = useCallback((label: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setUndoToast(label);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setUndoToast(null);
    }, 3500);
  }, []);

  const startSession = useCallback(
    (dueOnly = true, mode?: StudyMode) => {
      setErrorMessage(null);
      setUndoToast(null);
      const now = Date.now();
      setNowTick(now);
      if (mode) setStudyMode(mode);
      const limit = sessionLimit > 0 ? sessionLimit : undefined;
      const queue = scheduler.buildSessionQueue(languageFilteredCards, reviews, now, {
        topic: activeTopic,
        sourceTitle: activeSource,
        dueOnly,
        limit,
      });
      const effectiveQueue =
        queue.length > 0
          ? queue
          : scheduler.buildSessionQueue(languageFilteredCards, reviews, now, {
              topic: activeTopic,
              sourceTitle: activeSource,
              dueOnly: false,
              limit,
            });
      if (effectiveQueue.length === 0) return;
      setSessionQueue(effectiveQueue);
      setTurnNonce((n) => n + 1);
      setSessionTotal(effectiveQueue.length);
      setSessionCompleted(0);
      setUndoStack([]);
      setView('study');
    },
    [
      scheduler,
      languageFilteredCards,
      reviews,
      activeTopic,
      activeSource,
      sessionLimit,
      setErrorMessage,
      setNowTick,
      setStudyMode,
      setView,
    ]
  );

  const startStarredSession = useCallback(
    (mode: StudyMode = 'auto') => {
      setErrorMessage(null);
      setUndoToast(null);
      setStudyMode(mode);
      const starredCards = cards.filter(
        (c) => bookmarkedIds.has(c.id) && c.status !== 'inbox'
      );
      if (starredCards.length === 0) return;
      const limit = sessionLimit > 0 ? sessionLimit : undefined;
      const orderedStarred = scheduler.buildSessionQueue(
        starredCards.map((c) => ({ ...c, status: 'active' as const })),
        reviews,
        Date.now(),
        { dueOnly: false, limit }
      );
      setSessionQueue(orderedStarred);
      setTurnNonce((n) => n + 1);
      setSessionTotal(orderedStarred.length);
      setSessionCompleted(0);
      setUndoStack([]);
      setView('study');
    },
    [
      bookmarkedIds,
      cards,
      scheduler,
      reviews,
      sessionLimit,
      setErrorMessage,
      setStudyMode,
      setView,
    ]
  );

  const handleSwipe = useCallback(
    async (outcome: SwipeOutcome, format?: DispatchFormat, meta?: ReviewMeta) => {
      if (sessionQueue.length === 0) return;
      speech.stop();

      const currentCard = sessionQueue[0];
      const rest = sessionQueue.slice(1);
      const prevReview = reviews.get(currentCard.id);

      setUndoStack((stack) => [
        ...stack,
        {
          card: currentCard,
          previousQueue: sessionQueue,
          previousReview: prevReview,
          outcome,
        },
      ]);

      const nextQueue =
        outcome === 'again'
          ? scheduler.requeueMissedCard(rest, currentCard, 3)
          : rest;
      setSessionQueue(nextQueue);
      setTurnNonce((n) => n + 1);

      const activeUser = auth.currentUser;
      const ownerId = activeUser?.uid ?? 'guest';
      const updatedReview = scheduler.recordReview(
        currentCard.id,
        ownerId,
        outcome,
        prevReview,
        Date.now(),
        format,
        meta
      );

      setReviews((prev) => {
        const next = new Map(prev);
        next.set(currentCard.id, updatedReview);
        return next;
      });

      if (outcome === 'got_it') {
        setSessionCompleted((c) => c + 1);
        showUndoToast(
          meta?.usedHint ? '已記錄「理解（含提示）」' : '已記錄「相對理解」'
        );
      } else {
        showUndoToast('已記錄「相對不理解」，稍後再派發');
      }

      if (!activeUser) return;

      await enqueueCardWrite(currentCard.id, async () => {
        try {
          await progressRepo.saveReview(activeUser.uid, updatedReview);
        } catch (err) {
          setErrorMessage(formatUserError(err, '儲存複習進度失敗。'));
        }
      });
    },
    [
      enqueueCardWrite,
      progressRepo,
      reviews,
      scheduler,
      sessionQueue,
      setErrorMessage,
      setReviews,
      showUndoToast,
      speech,
    ]
  );

  const handleUndo = useCallback(async () => {
    if (undoStack.length === 0) return;
    speech.stop();
    setUndoToast(null);
    const last = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    setSessionQueue(last.previousQueue);
    setTurnNonce((n) => n + 1);
    if (last.outcome === 'got_it') {
      setSessionCompleted((c) => Math.max(c - 1, 0));
    }

    setReviews((prev) => {
      const next = new Map(prev);
      if (last.previousReview) next.set(last.card.id, last.previousReview);
      else next.delete(last.card.id);
      return next;
    });

    const activeUser = auth.currentUser;
    if (!activeUser) return;

    await enqueueCardWrite(last.card.id, async () => {
      try {
        if (last.previousReview) {
          await progressRepo.saveReview(activeUser.uid, last.previousReview);
        } else {
          await progressRepo.deleteReview(activeUser.uid, last.card.id);
        }
      } catch (err) {
        setErrorMessage(
          formatUserError(
            err,
            last.previousReview ? '復原複習進度失敗。' : '復原首次紀錄失敗。'
          )
        );
      }
    });
  }, [enqueueCardWrite, progressRepo, setErrorMessage, setReviews, speech, undoStack]);

  const handleSpeak = useCallback(
    (text: string) => {
      speech.speak(text, speechRate);
    },
    [speech, speechRate]
  );

  return {
    sessionQueue,
    turnNonce,
    sessionCompleted,
    sessionTotal,
    canUndo: undoStack.length > 0,
    undoToast,
    resetSession,
    startSession,
    startStarredSession,
    handleSwipe,
    handleUndo,
    handleSpeak,
  };
}
