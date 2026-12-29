import type { User } from 'firebase/auth';
import { useCallback } from 'react';
import type {
  AutomationQueueItem,
  Card,
  ReviewRecord,
} from '../../domain/types';
import { canonicalizeYoutubeUrl } from '../../domain/validation';
import { zeroTrustApi } from '../../services/apiClient';
import { isSandboxMode } from '../../storage/sandboxRepo';

export function useSourceActions({
  ensureSignedIn,
  activeSource,
  setCards,
  setReviews,
  setBookmarkedIds,
  setAutomationQueue,
  setActiveSource,
  setStatusMessage,
  setErrorMessage,
  formatUserError,
}: {
  ensureSignedIn: () => Promise<User | null>;
  activeSource: string;
  setCards: React.Dispatch<React.SetStateAction<Card[]>>;
  setReviews: React.Dispatch<React.SetStateAction<Map<string, ReviewRecord>>>;
  setBookmarkedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setAutomationQueue: React.Dispatch<React.SetStateAction<AutomationQueueItem[]>>;
  setActiveSource: React.Dispatch<React.SetStateAction<string>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
  formatUserError: (err: unknown, fallback: string) => string;
}) {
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
            c.sourceTitle === sourceTitle && c.status !== 'inbox'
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
              .filter((c) => c.sourceTitle === sourceTitle && c.status !== 'inbox')
              .map((c) => c.id);
            return prev.filter(
              (c) => !(c.sourceTitle === sourceTitle && c.status !== 'inbox')
            );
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
        setCards((prev) =>
          prev.filter(
            (c) => !(c.sourceTitle === sourceTitle && c.status !== 'inbox')
          )
        );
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
            c.sourceTitle === oldTitle && c.status !== 'inbox'
              ? { ...c, sourceTitle: cleaned }
              : c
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

  const handleAcceptInboxSource = useCallback(
    async (sourceTitle: string) => {
      setErrorMessage(null);
      setStatusMessage(null);
      const activeUser = await ensureSignedIn();
      if (!activeUser) return;

      try {
        if (!isSandboxMode()) {
          await zeroTrustApi.acceptSource(sourceTitle);
        }
        setCards((prev) =>
          prev.map((c) =>
            c.sourceTitle === sourceTitle && c.status === 'inbox'
              ? { ...c, status: 'active' }
              : c
          )
        );
        setStatusMessage(`已將「${sourceTitle}」收進主詞庫。`);
      } catch (err) {
        setErrorMessage(formatUserError(err, '收進詞庫失敗。'));
      }
    },
    [ensureSignedIn, formatUserError, setCards, setErrorMessage, setStatusMessage]
  );

  const handleDismissInboxSource = useCallback(
    async (sourceTitle: string) => {
      setErrorMessage(null);
      setStatusMessage(null);
      const activeUser = await ensureSignedIn();
      if (!activeUser) return;

      try {
        if (!isSandboxMode()) {
          await zeroTrustApi.dismissSource(sourceTitle);
        }
        setCards((prev) =>
          prev.filter(
            (c) => !(c.sourceTitle === sourceTitle && c.status === 'inbox')
          )
        );
        setStatusMessage(`已略過「${sourceTitle}」，之後不會再重複推薦這支影片。`);
      } catch (err) {
        setErrorMessage(formatUserError(err, '略過推薦教材失敗。'));
      }
    },
    [ensureSignedIn, formatUserError, setCards, setErrorMessage, setStatusMessage]
  );

  const handleEnqueueYoutubeUrl = useCallback(
    async (url: string, topic: string): Promise<boolean> => {
      setErrorMessage(null);
      setStatusMessage(null);
      const activeUser = await ensureSignedIn();
      if (!activeUser) return false;

      const parsed = canonicalizeYoutubeUrl(url);
      if (!parsed) {
        setErrorMessage('請貼上有效的 YouTube 影片連結（youtube.com 或 youtu.be）。');
        return false;
      }

      try {
        if (isSandboxMode()) {
          const now = Date.now();
          const localItem: AutomationQueueItem = {
            id: parsed.id,
            url: parsed.url,
            topic: topic.trim() || 'AI Engineering',
            status: 'queued',
            createdAt: now,
            updatedAt: now,
          };
          setAutomationQueue((prev) => [
            localItem,
            ...prev.filter((item) => item.id !== localItem.id),
          ]);
          return true;
        }
        const res = await zeroTrustApi.enqueueUrl(url, topic);
        setAutomationQueue(res.queue);
        return true;
      } catch (err) {
        setErrorMessage(formatUserError(err, '排入背景待處理失敗。'));
        return false;
      }
    },
    [
      ensureSignedIn,
      formatUserError,
      setAutomationQueue,
      setErrorMessage,
      setStatusMessage,
    ]
  );

  const handleCancelQueueItem = useCallback(
    async (id: string) => {
      setErrorMessage(null);
      setStatusMessage(null);
      const activeUser = await ensureSignedIn();
      if (!activeUser) return;

      try {
        if (isSandboxMode()) {
          setAutomationQueue((prev) => prev.filter((item) => item.id !== id));
          return;
        }
        const res = await zeroTrustApi.cancelQueueItem(id);
        setAutomationQueue(res.queue);
      } catch (err) {
        setErrorMessage(formatUserError(err, '取消待處理影片失敗。'));
      }
    },
    [ensureSignedIn, formatUserError, setAutomationQueue, setErrorMessage, setStatusMessage]
  );

  return {
    handleArchiveSource,
    handleDeleteSource,
    handleRenameSource,
    handleAcceptInboxSource,
    handleDismissInboxSource,
    handleEnqueueYoutubeUrl,
    handleCancelQueueItem,
  };
}
