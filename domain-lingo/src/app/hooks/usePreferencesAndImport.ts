import type { User } from 'firebase/auth';
import { useCallback, useEffect, useRef } from 'react';
import type { Card, DisplayMode, UserPreferences } from '../../domain/types';
import type { MaterialIngestor } from '../../ingestors/interface';
import { auth } from '../../services/firebase';
import type { CardRepository, ProgressRepository } from '../../storage/interface';
import { formatUserError, mergeCardsById } from './helpers';

export function usePreferencesAndImport({
  cardRepo,
  progressRepo,
  ingestors,
  ensureSignedIn,
  displayMode,
  speechRate,
  bookmarkedIds,
  setCards,
  setBookmarkedIds,
  setDisplayMode,
  setSpeechRate,
  setStatusMessage,
  setErrorMessage,
}: {
  cardRepo: CardRepository;
  progressRepo: ProgressRepository;
  ingestors: MaterialIngestor[];
  ensureSignedIn: () => Promise<User | null>;
  displayMode: DisplayMode;
  speechRate: number;
  bookmarkedIds: Set<string>;
  setCards: React.Dispatch<React.SetStateAction<Card[]>>;
  setBookmarkedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setDisplayMode: React.Dispatch<React.SetStateAction<DisplayMode>>;
  setSpeechRate: React.Dispatch<React.SetStateAction<number>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const prefsRef = useRef({ displayMode, speechRate });

  useEffect(() => {
    prefsRef.current = { displayMode, speechRate };
  }, [displayMode, speechRate]);

  const persistPrefs = useCallback(
    async (
      targetUser: User,
      overrides: Partial<Omit<UserPreferences, 'ownerId'>>
    ) => {
      const latest = prefsRef.current;
      const next: UserPreferences = {
        ownerId: targetUser.uid,
        displayMode: overrides.displayMode ?? latest.displayMode,
        speechRate: overrides.speechRate ?? latest.speechRate,
      };
      prefsRef.current = {
        displayMode: next.displayMode,
        speechRate: next.speechRate,
      };
      await progressRepo.savePreferences(targetUser.uid, next);
    },
    [progressRepo]
  );

  const handleToggleDisplayMode = useCallback(
    async (mode: DisplayMode) => {
      setDisplayMode(mode);
      if (!auth.currentUser) return;
      try {
        await persistPrefs(auth.currentUser, { displayMode: mode });
      } catch (err) {
        setErrorMessage(formatUserError(err, '儲存顯示模式失敗。'));
      }
    },
    [persistPrefs, setDisplayMode, setErrorMessage]
  );

  const handleToggleSpeechRate = useCallback(async () => {
    const nextRate = prefsRef.current.speechRate === 1.0 ? 0.85 : 1.0;
    setSpeechRate(nextRate);
    if (!auth.currentUser) return;
    try {
      await persistPrefs(auth.currentUser, { speechRate: nextRate });
    } catch (err) {
      setErrorMessage(formatUserError(err, '儲存語速設定失敗。'));
    }
  }, [persistPrefs, setErrorMessage, setSpeechRate]);

  const handleToggleBookmark = useCallback(
    async (cardId: string) => {
      const nextStarred = !bookmarkedIds.has(cardId);
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (nextStarred) next.add(cardId);
        else next.delete(cardId);
        return next;
      });

      const activeUser = auth.currentUser;
      if (!activeUser) return;

      try {
        await progressRepo.setBookmark(activeUser.uid, cardId, nextStarred);
      } catch (err) {
        setBookmarkedIds((prev) => {
          const rollback = new Set(prev);
          if (nextStarred) rollback.delete(cardId);
          else rollback.add(cardId);
          return rollback;
        });
        setErrorMessage(formatUserError(err, '更新單字收藏失敗。'));
      }
    },
    [bookmarkedIds, progressRepo, setBookmarkedIds, setErrorMessage]
  );

  const handleImportPack = useCallback(
    async (rawInput: string): Promise<{ count: number; warnings: string[] }> => {
      setErrorMessage(null);
      setStatusMessage(null);

      const ingestor = ingestors.find((item) => item.canHandle(rawInput));
      if (!ingestor) {
        throw new Error(
          '無法辨識貼上的內容格式，請提供 JSON 陣列或 { "cards": [...] }。'
        );
      }
      const result = await ingestor.ingest(rawInput);

      const activeUser = await ensureSignedIn();
      if (!activeUser) {
        throw new Error('請先登入 Google 帳號以儲存匯入的卡包。');
      }

      try {
        await cardRepo.upsertCards(activeUser.uid, result.cards);
        setCards((prev) => mergeCardsById(prev, result.cards));
      } catch (err) {
        throw new Error(
          formatUserError(err, '儲存匯入卡包失敗，請確認網路連線後再試。')
        );
      }
      setStatusMessage(`已成功匯入 ${result.cards.length} 張卡片。`);
      return { count: result.cards.length, warnings: result.warnings };
    },
    [cardRepo, ensureSignedIn, ingestors, setCards, setErrorMessage, setStatusMessage]
  );

  return {
    handleToggleDisplayMode,
    handleToggleSpeechRate,
    handleToggleBookmark,
    handleImportPack,
  };
}
