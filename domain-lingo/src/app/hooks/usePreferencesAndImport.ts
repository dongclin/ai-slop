import type { User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Card, DisplayMode, UserPreferences } from '../../domain/types';
import { extractSpreadsheetId } from '../../domain/validation';
import type { MaterialIngestor } from '../../ingestors/interface';
import { auth } from '../../services/firebase';
import { isWorkspaceAuthConfigured } from '../../services/googleAuth';
import type { CardSource } from '../../sources/interface';
import type { CardRepository, ProgressRepository } from '../../storage/interface';
import { formatUserError, mergeCardsById } from './helpers';

export function usePreferencesAndImport({
  cardRepo,
  progressRepo,
  ingestors,
  createSheetsSource,
  ensureSignedIn,
  displayMode,
  speechRate,
  spreadsheetId,
  lastSyncedAt,
  bookmarkedIds,
  setCards,
  setBookmarkedIds,
  setDisplayMode,
  setSpeechRate,
  setSpreadsheetId,
  setLastSyncedAt,
  setStatusMessage,
  setErrorMessage,
}: {
  cardRepo: CardRepository;
  progressRepo: ProgressRepository;
  ingestors: MaterialIngestor[];
  createSheetsSource: (spreadsheetId: string) => CardSource;
  ensureSignedIn: () => Promise<User | null>;
  displayMode: DisplayMode;
  speechRate: number;
  spreadsheetId: string;
  lastSyncedAt: number | null;
  bookmarkedIds: Set<string>;
  setCards: React.Dispatch<React.SetStateAction<Card[]>>;
  setBookmarkedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setDisplayMode: React.Dispatch<React.SetStateAction<DisplayMode>>;
  setSpeechRate: React.Dispatch<React.SetStateAction<number>>;
  setSpreadsheetId: React.Dispatch<React.SetStateAction<string>>;
  setLastSyncedAt: React.Dispatch<React.SetStateAction<number | null>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const [syncing, setSyncing] = useState(false);

  const prefsRef = useRef({
    displayMode,
    speechRate,
    spreadsheetId,
    lastSyncedAt,
  });

  useEffect(() => {
    prefsRef.current = { displayMode, speechRate, spreadsheetId, lastSyncedAt };
  }, [displayMode, speechRate, spreadsheetId, lastSyncedAt]);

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
        spreadsheetId:
          overrides.spreadsheetId !== undefined
            ? overrides.spreadsheetId
            : latest.spreadsheetId,
        lastSyncedAt:
          overrides.lastSyncedAt !== undefined
            ? overrides.lastSyncedAt
            : latest.lastSyncedAt,
      };
      prefsRef.current = {
        displayMode: next.displayMode,
        speechRate: next.speechRate,
        spreadsheetId: next.spreadsheetId,
        lastSyncedAt: next.lastSyncedAt,
      };
      await progressRepo.savePreferences(targetUser.uid, next);
    },
    [progressRepo]
  );

  const handleSaveSpreadsheetId = useCallback(
    async (rawInput: string) => {
      setErrorMessage(null);
      setStatusMessage(null);
      const trimmed = rawInput.trim();
      const extracted = trimmed ? extractSpreadsheetId(trimmed) : '';
      if (trimmed && !extracted) {
        setErrorMessage('無法辨識試算表網址或 ID，請貼上完整的 Google 試算表連結。');
        return false;
      }

      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;

      setSpreadsheetId(extracted);
      try {
        await persistPrefs(activeUser, { spreadsheetId: extracted });
        setStatusMessage(
          extracted ? '已綁定你的個人 Google 試算表。' : '已清除試算表綁定。'
        );
        return true;
      } catch (err) {
        setErrorMessage(formatUserError(err, '儲存試算表設定失敗。'));
        return false;
      }
    },
    [ensureSignedIn, persistPrefs, setErrorMessage, setSpreadsheetId, setStatusMessage]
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

  const handleSyncSheets = useCallback(async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    const activeUser = await ensureSignedIn();
    if (!activeUser) return;

    if (!spreadsheetId.trim()) {
      setErrorMessage('請先點「設定試算表」貼上你自己的 Google 試算表連結。');
      return;
    }

    if (!isWorkspaceAuthConfigured()) {
      setErrorMessage(
        '目前尚未綁定試算表直接讀取權限。你仍可透過「＋ 新增教材」貼上 YouTube 影片連結或 JSON 卡包。'
      );
      return;
    }

    setSyncing(true);
    try {
      const source = createSheetsSource(spreadsheetId);
      const sheetCards = await source.fetchCards();
      if (sheetCards.length === 0) {
        setStatusMessage('試算表中目前沒有可同步的有效卡片。');
        return;
      }
      await cardRepo.upsertCards(activeUser.uid, sheetCards);
      setCards((prev) => mergeCardsById(prev, sheetCards));
      const now = Date.now();
      setLastSyncedAt(now);
      await persistPrefs(activeUser, { lastSyncedAt: now, spreadsheetId });
      setStatusMessage(`已從 Google 試算表同步 ${sheetCards.length} 張卡片。`);
    } catch (err) {
      setErrorMessage(
        formatUserError(err, '同步試算表失敗，請重新授權後再試。')
      );
    } finally {
      setSyncing(false);
    }
  }, [
    cardRepo,
    createSheetsSource,
    ensureSignedIn,
    persistPrefs,
    setCards,
    setErrorMessage,
    setLastSyncedAt,
    setStatusMessage,
    spreadsheetId,
  ]);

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
    syncing,
    handleSaveSpreadsheetId,
    handleToggleDisplayMode,
    handleToggleSpeechRate,
    handleToggleBookmark,
    handleSyncSheets,
    handleImportPack,
  };
}
