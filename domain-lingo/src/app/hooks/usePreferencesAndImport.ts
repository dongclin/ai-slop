import type { User } from 'firebase/auth';
import { useCallback, useEffect, useRef } from 'react';
import type {
  AutomationCardCount,
  Card,
  DisplayMode,
  UserPreferences,
} from '../../domain/types';
import type { MaterialIngestor } from '../../ingestors/interface';
import { auth } from '../../services/firebase';
import type { CardRepository, ProgressRepository } from '../../storage/interface';
import { formatUserError, mergeCardsById } from './helpers';

export interface AppPreferencesState {
  displayMode: DisplayMode;
  speechRate: number;
  onboardingSeen: boolean;
  automationTopic: string;
  automationBrief: string;
  automationCardCount: AutomationCardCount;
}

export function usePreferencesAndImport({
  cardRepo,
  progressRepo,
  ingestors,
  ensureSignedIn,
  preferences,
  bookmarkedIds,
  setCards,
  setBookmarkedIds,
  setPreferences,
  setStatusMessage,
  setErrorMessage,
}: {
  cardRepo: CardRepository;
  progressRepo: ProgressRepository;
  ingestors: MaterialIngestor[];
  ensureSignedIn: () => Promise<User | null>;
  preferences: AppPreferencesState;
  bookmarkedIds: Set<string>;
  setCards: React.Dispatch<React.SetStateAction<Card[]>>;
  setBookmarkedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setPreferences: React.Dispatch<React.SetStateAction<AppPreferencesState>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const prefsRef = useRef(preferences);

  useEffect(() => {
    prefsRef.current = preferences;
  }, [preferences]);

  const persistPrefs = useCallback(
    async (
      targetUser: User,
      overrides: Partial<Omit<UserPreferences, 'ownerId'>>
    ) => {
      const next: AppPreferencesState = {
        displayMode: overrides.displayMode ?? prefsRef.current.displayMode,
        speechRate: overrides.speechRate ?? prefsRef.current.speechRate,
        onboardingSeen:
          overrides.onboardingSeen ?? prefsRef.current.onboardingSeen,
        automationTopic:
          overrides.automationTopic ?? prefsRef.current.automationTopic,
        automationBrief:
          overrides.automationBrief ?? prefsRef.current.automationBrief,
        automationCardCount:
          overrides.automationCardCount ?? prefsRef.current.automationCardCount,
      };
      prefsRef.current = next;
      await progressRepo.savePreferences(targetUser.uid, {
        ownerId: targetUser.uid,
        ...overrides,
      });
    },
    [progressRepo]
  );

  const handleToggleDisplayMode = useCallback(
    async (mode: DisplayMode) => {
      setPreferences((prev) => ({ ...prev, displayMode: mode }));
      const targetUser = auth.currentUser;
      if (!targetUser) return;
      try {
        await persistPrefs(targetUser, { displayMode: mode });
      } catch (err) {
        setErrorMessage(formatUserError(err, '儲存顯示模式失敗。'));
      }
    },
    [persistPrefs, setErrorMessage, setPreferences]
  );

  const handleToggleSpeechRate = useCallback(async () => {
    const nextRate = prefsRef.current.speechRate === 1.0 ? 0.85 : 1.0;
    setPreferences((prev) => ({ ...prev, speechRate: nextRate }));
    const targetUser = auth.currentUser;
    if (!targetUser) return;
    try {
      await persistPrefs(targetUser, { speechRate: nextRate });
    } catch (err) {
      setErrorMessage(formatUserError(err, '儲存語速設定失敗。'));
    }
  }, [persistPrefs, setErrorMessage, setPreferences]);

  const handleDismissOnboarding = useCallback(async () => {
    setPreferences((prev) => ({ ...prev, onboardingSeen: true }));
    const targetUser = auth.currentUser;
    if (!targetUser) return;
    try {
      await persistPrefs(targetUser, { onboardingSeen: true });
    } catch {
      // Optimistically dismissed for current session; never block UI on transient failure.
    }
  }, [persistPrefs, setPreferences]);

  const handleSaveAutomationPreferences = useCallback(
    async (
      topic: string,
      brief: string,
      cardCount: AutomationCardCount = 'auto'
    ): Promise<boolean> => {
      const cleanTopic = topic.trim().slice(0, 60) || 'AI Engineering';
      const cleanBrief = brief.trim().slice(0, 240);
      const cleanCardCount: AutomationCardCount =
        cardCount === 'auto'
          ? 'auto'
          : Math.min(Math.max(Math.round(cardCount), 5), 30);
      setErrorMessage(null);
      setStatusMessage(null);
      setPreferences((prev) => ({
        ...prev,
        automationTopic: cleanTopic,
        automationBrief: cleanBrief,
        automationCardCount: cleanCardCount,
      }));
      const targetUser = auth.currentUser;
      if (!targetUser) return true;
      try {
        await persistPrefs(targetUser, {
          automationTopic: cleanTopic,
          automationBrief: cleanBrief,
          automationCardCount: cleanCardCount,
        });
        const countLabel =
          cleanCardCount === 'auto' ? 'AI 決定' : `${cleanCardCount} 張`;
        setStatusMessage(`已更新每日推薦設定：${cleanTopic}（${countLabel}）`);
        return true;
      } catch (err) {
        setErrorMessage(formatUserError(err, '儲存每日推薦設定失敗。'));
        return false;
      }
    },
    [persistPrefs, setErrorMessage, setPreferences, setStatusMessage]
  );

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
    handleDismissOnboarding,
    handleSaveAutomationPreferences,
    handleToggleBookmark,
    handleImportPack,
  };
}
