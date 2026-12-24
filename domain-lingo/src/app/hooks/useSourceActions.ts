import type { User } from 'firebase/auth';
import { useCallback } from 'react';
import type {
  Card,
  CardLanguage,
  IngestQuotaStatus,
  ReviewRecord,
  YouTubeIngestRequest,
  YouTubeIngestResponse,
} from '../../domain/types';
import { ApiError, zeroTrustApi } from '../../services/apiClient';
import {
  buildSandboxYouTubeResponse,
  isSandboxMode,
} from '../../storage/sandboxRepo';

function mergeCardsById(existing: Card[], incoming: Card[]): Card[] {
  const byId = new Map<string, Card>();
  for (const c of existing) byId.set(c.id, c);
  for (const c of incoming) byId.set(c.id, c);
  return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
}

export function useSourceActions({
  ensureSignedIn,
  quota,
  activeSource,
  setCards,
  setReviews,
  setBookmarkedIds,
  setQuota,
  setActiveLanguage,
  setActiveTopic,
  setActiveSource,
  setStatusMessage,
  setErrorMessage,
  formatUserError,
}: {
  ensureSignedIn: () => Promise<User | null>;
  quota: IngestQuotaStatus | null;
  activeSource: string;
  setCards: React.Dispatch<React.SetStateAction<Card[]>>;
  setReviews: React.Dispatch<React.SetStateAction<Map<string, ReviewRecord>>>;
  setBookmarkedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setQuota: React.Dispatch<React.SetStateAction<IngestQuotaStatus | null>>;
  setActiveLanguage: React.Dispatch<React.SetStateAction<CardLanguage>>;
  setActiveTopic: React.Dispatch<React.SetStateAction<string>>;
  setActiveSource: React.Dispatch<React.SetStateAction<string>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  formatUserError: (err: unknown, fallback: string) => string;
}) {
  const handleIngestYouTube = useCallback(
    async (payload: YouTubeIngestRequest): Promise<YouTubeIngestResponse> => {
      setErrorMessage(null);
      setStatusMessage(null);
      if (quota?.monthlyBlocked) {
        throw new ApiError(
          429,
          'MONTHLY_QUOTA_EXCEEDED',
          '本月全站影片轉卡額度已達上限，已暫停送出新請求，將於下月 1 日自動恢復。'
        );
      }

      const activeUser = await ensureSignedIn();
      if (!activeUser) {
        throw new Error('請先登入白名單 Google 帳號再使用影片轉卡功能。');
      }

      try {
        const res = isSandboxMode()
          ? buildSandboxYouTubeResponse(payload, quota)
          : await zeroTrustApi.ingestYouTube(payload);
        setCards((prev) => mergeCardsById(prev, res.cards));
        setQuota(res.quota);
        const nextLang: CardLanguage =
          res.language === 'ja' || payload.language === 'ja' ? 'ja' : 'en';
        setActiveLanguage(nextLang);
        setActiveTopic('ALL');
        setActiveSource('ALL');
        setStatusMessage(
          `已從影片「${res.sourceTitle}」生成 ${res.count} 張【${res.topic}】字卡！`
        );
        return res;
      } catch (err) {
        if (err instanceof ApiError && err.data?.quota) {
          setQuota(err.data.quota as IngestQuotaStatus);
        }
        throw err;
      }
    },
    [
      ensureSignedIn,
      quota,
      setActiveLanguage,
      setActiveSource,
      setActiveTopic,
      setCards,
      setErrorMessage,
      setQuota,
      setStatusMessage,
    ]
  );

  const handleArchiveSource = useCallback(
    async (sourceTitle: string, archived: boolean) => {
      setErrorMessage(null);
      setStatusMessage(null);
      const activeUser = await ensureSignedIn();
      if (!activeUser) return;

      try {
        if (!isSandboxMode()) {
          await zeroTrustApi.archiveSource(sourceTitle, archived);
        }
        setCards((prev) =>
          prev.map((c) =>
            c.sourceTitle === sourceTitle
              ? { ...c, status: archived ? 'archived' : 'active' }
              : c
          )
        );
        if (archived && activeSource === sourceTitle) {
          setActiveSource('ALL');
        }
        setStatusMessage(
          archived
            ? `已封存教材「${sourceTitle}」（單字卡與單字本紀錄皆完整保留）。`
            : `已還原教材「${sourceTitle}」。`
        );
      } catch (err) {
        setErrorMessage(formatUserError(err, '更新教材封存狀態失敗。'));
      }
    },
    [
      activeSource,
      ensureSignedIn,
      formatUserError,
      setActiveSource,
      setCards,
      setErrorMessage,
      setStatusMessage,
    ]
  );

  const handleDeleteSource = useCallback(
    async (sourceTitle: string) => {
      setErrorMessage(null);
      setStatusMessage(null);
      const activeUser = await ensureSignedIn();
      if (!activeUser) return;

      try {
        if (isSandboxMode()) {
          let removedIds: string[] = [];
          setCards((prev) => {
            removedIds = prev
              .filter((c) => c.sourceTitle === sourceTitle)
              .map((c) => c.id);
            return prev.filter((c) => c.sourceTitle !== sourceTitle);
          });
          const deletedSet = new Set(removedIds);
          setReviews((prev) => {
            const next = new Map(prev);
            for (const id of deletedSet) next.delete(id);
            return next;
          });
          setBookmarkedIds((prev) => {
            const next = new Set(prev);
            for (const id of deletedSet) next.delete(id);
            return next;
          });
          if (activeSource === sourceTitle) {
            setActiveSource('ALL');
          }
          setStatusMessage(`已於沙盒刪除教材「${sourceTitle}」。`);
          return;
        }
        const res = await zeroTrustApi.deleteSource(sourceTitle);
        const deletedSet = new Set(res.deletedIds);
        setCards((prev) => prev.filter((c) => c.sourceTitle !== sourceTitle));
        setReviews((prev) => {
          const next = new Map(prev);
          for (const id of deletedSet) next.delete(id);
          return next;
        });
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          for (const id of deletedSet) next.delete(id);
          return next;
        });
        if (activeSource === sourceTitle) {
          setActiveSource('ALL');
        }
        setStatusMessage(
          `已永久刪除教材「${sourceTitle}」與底下 ${res.deletedCards} 張單字卡。`
        );
      } catch (err) {
        setErrorMessage(formatUserError(err, '刪除教材失敗。'));
      }
    },
    [
      activeSource,
      ensureSignedIn,
      formatUserError,
      setActiveSource,
      setBookmarkedIds,
      setCards,
      setErrorMessage,
      setReviews,
      setStatusMessage,
    ]
  );

  const handleRenameSource = useCallback(
    async (oldTitle: string, newTitle: string): Promise<boolean> => {
      const cleaned = newTitle.trim();
      if (!cleaned || cleaned === oldTitle) return false;
      setErrorMessage(null);
      setStatusMessage(null);
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;

      try {
        if (!isSandboxMode()) {
          await zeroTrustApi.renameSource(oldTitle, cleaned);
        }
        setCards((prev) =>
          prev.map((c) =>
            c.sourceTitle === oldTitle ? { ...c, sourceTitle: cleaned } : c
          )
        );
        if (activeSource === oldTitle) {
          setActiveSource(cleaned);
        }
        setStatusMessage(`已將教材重新命名為「${cleaned}」。`);
        return true;
      } catch (err) {
        setErrorMessage(formatUserError(err, '重新命名教材失敗。'));
        return false;
      }
    },
    [
      activeSource,
      ensureSignedIn,
      formatUserError,
      setActiveSource,
      setCards,
      setErrorMessage,
      setStatusMessage,
    ]
  );

  return {
    handleIngestYouTube,
    handleArchiveSource,
    handleDeleteSource,
    handleRenameSource,
  };
}
