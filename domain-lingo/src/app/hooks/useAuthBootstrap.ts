import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AutomationQueueItem,
  Card,
  DisplayMode,
  ReviewRecord,
} from '../../domain/types';
import { ApiError, zeroTrustApi } from '../../services/apiClient';
import {
  auth,
  getStandaloneBrowserUrl,
  isEmbeddedPreview,
  SignInPopupFallbackError,
  signInWithGoogle,
  signOutUser,
} from '../../services/firebase';
import {
  isLocalDevAuthMode,
  subscribeLocalDevAuth,
} from '../../services/localDevAuth';
import type { CardRepository, ProgressRepository } from '../../storage/interface';
import { isSandboxMode, SANDBOX_USER } from '../../storage/sandboxRepo';
import { formatUserError } from './helpers';

const REFRESH_COOLDOWN_MS = 10_000;

export function useAuthBootstrap({
  cardRepo,
  progressRepo,
  onResetAccountState,
  onApplyCards,
  onApplyReviews,
  onApplyBookmarks,
  onApplyPreferences,
  onApplyQueue,
  onApplyAutomationEnabled,
  onSetNowTick,
  setStatusMessage,
  setErrorMessage,
}: {
  cardRepo: CardRepository;
  progressRepo: ProgressRepository;
  onResetAccountState: () => void;
  onApplyCards: (cards: Card[]) => void;
  onApplyReviews: (reviews: Map<string, ReviewRecord>) => void;
  onApplyBookmarks: (bookmarkedIds: Set<string>) => void;
  onApplyPreferences: (prefs: {
    displayMode: DisplayMode;
    speechRate: number;
    onboardingSeen?: boolean;
    automationTopic?: string;
    automationBrief?: string;
    automationCardCount?: 'auto' | number;
  }) => void;
  onApplyQueue?: (queue: AutomationQueueItem[]) => void;
  onApplyAutomationEnabled?: (enabled: boolean) => void;
  onSetNowTick: (now: number) => void;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const [user, setUser] = useState<User | null>(() =>
    isSandboxMode() ? SANDBOX_USER : null
  );
  const [authReady, setAuthReady] = useState(() => isSandboxMode());
  const [bootstrapReady, setBootstrapReady] = useState(() => isSandboxMode());
  const [accessDenied, setAccessDenied] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [needsExternalSignInUrl, setNeedsExternalSignInUrl] = useState<string | null>(
    null
  );
  const bootstrapSeqRef = useRef(0);
  const refreshInFlightRef = useRef(false);
  const lastRefreshAtRef = useRef(0);

  const applyBootstrapPayload = useCallback(
    (data: Awaited<ReturnType<typeof zeroTrustApi.bootstrap>>) => {
      onApplyCards(data.cards);
      const revMap = new Map<string, ReviewRecord>();
      for (const r of data.reviews) revMap.set(r.cardId, r);
      onApplyReviews(revMap);
      onApplyBookmarks(new Set(data.bookmarkedIds));
      if (data.preferences) {
        onApplyPreferences({
          displayMode: data.preferences.displayMode,
          speechRate: data.preferences.speechRate || 1.0,
          onboardingSeen: data.preferences.onboardingSeen === true,
          automationTopic: data.preferences.automationTopic,
          automationBrief: data.preferences.automationBrief,
          automationCardCount: data.preferences.automationCardCount,
        });
      }
      onApplyAutomationEnabled?.(data.automationEnabled === true);
      onApplyQueue?.(data.automationQueue ?? []);
    },
    [
      onApplyAutomationEnabled,
      onApplyBookmarks,
      onApplyCards,
      onApplyPreferences,
      onApplyQueue,
      onApplyReviews,
    ]
  );

  const refreshAccountData = useCallback(
    async (force = false) => {
      if (isSandboxMode() || !auth.currentUser) return;
      if (typeof auth.currentUser.getIdToken !== 'function') return;
      if (refreshInFlightRef.current) return;
      const now = Date.now();
      if (!force && now - lastRefreshAtRef.current < REFRESH_COOLDOWN_MS) return;

      refreshInFlightRef.current = true;
      lastRefreshAtRef.current = now;
      const seq = ++bootstrapSeqRef.current;
      try {
        const data = await zeroTrustApi.bootstrap();
        if (seq !== bootstrapSeqRef.current) return;
        applyBootstrapPayload(data);
      } catch {
        // Quiet background refresh; keep existing UI state intact on transient network blips.
      } finally {
        refreshInFlightRef.current = false;
      }
    },
    [applyBootstrapPayload]
  );

  useEffect(() => {
    const refreshClock = () => {
      if (document.visibilityState === 'visible') {
        onSetNowTick(Date.now());
      }
    };
    document.addEventListener('visibilitychange', refreshClock);
    window.addEventListener('focus', refreshClock);
    return () => {
      document.removeEventListener('visibilitychange', refreshClock);
      window.removeEventListener('focus', refreshClock);
    };
  }, [onSetNowTick]);

  useEffect(() => {
    let cancelled = false;

    const hydrateLocalRepos = async (uid: string, seq: number) => {
      const [cards, progress] = await Promise.all([
        cardRepo.loadCards ? cardRepo.loadCards(uid) : Promise.resolve(null),
        progressRepo.loadProgress ? progressRepo.loadProgress(uid) : Promise.resolve(null),
      ]);
      if (cancelled || seq !== bootstrapSeqRef.current) return;
      if (cards) onApplyCards(cards);
      if (progress) {
        onApplyReviews(progress.reviews);
        onApplyBookmarks(progress.bookmarkedIds);
        if (progress.preferences) {
          onApplyPreferences({
            displayMode: progress.preferences.displayMode,
            speechRate: progress.preferences.speechRate || 1.0,
            onboardingSeen: progress.preferences.onboardingSeen === true,
            automationTopic: progress.preferences.automationTopic,
            automationBrief: progress.preferences.automationBrief,
            automationCardCount: progress.preferences.automationCardCount,
          });
        }
      }
      setBootstrapReady(true);
    };

    if (isSandboxMode()) {
      setUser(SANDBOX_USER);
      setAuthReady(true);
      const seq = ++bootstrapSeqRef.current;
      void hydrateLocalRepos(SANDBOX_USER.uid, seq);
      return () => {
        cancelled = true;
      };
    }

    let preserveDeniedOnSignOut = false;
    const subscribeAuth = isLocalDevAuthMode()
      ? subscribeLocalDevAuth
      : (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

    const unsubAuth = subscribeAuth((nextUser) => {
      const seq = ++bootstrapSeqRef.current;
      onResetAccountState();
      setBootstrapReady(false);
      if (!nextUser && preserveDeniedOnSignOut) {
        preserveDeniedOnSignOut = false;
      } else {
        setAccessDenied(false);
      }
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setLoadingAccount(false);
        return;
      }

      if (cardRepo.loadCards || progressRepo.loadProgress) {
        void hydrateLocalRepos(nextUser.uid, seq).catch((err) => {
          if (!cancelled && seq === bootstrapSeqRef.current) {
            setErrorMessage(formatUserError(err, '讀取個人資料失敗，請稍後再試。'));
          }
        });
      }

      if (typeof nextUser.getIdToken !== 'function') return;

      setLoadingAccount(true);
      void zeroTrustApi
        .bootstrap()
        .then((data) => {
          if (cancelled || seq !== bootstrapSeqRef.current) return;
          applyBootstrapPayload(data);
          setBootstrapReady(true);
        })
        .catch(async (err) => {
          if (cancelled || seq !== bootstrapSeqRef.current) return;
          if (err instanceof ApiError && err.status === 403) {
            preserveDeniedOnSignOut = true;
            setAccessDenied(true);
            setErrorMessage(err.message);
            await signOutUser().catch(() => undefined);
            return;
          }
          setErrorMessage(
            formatUserError(err, '無法連線至個人雲端空間，請重新整理再試。')
          );
        })
        .finally(() => {
          if (!cancelled && seq === bootstrapSeqRef.current) setLoadingAccount(false);
        });
    });

    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, [
    applyBootstrapPayload,
    cardRepo,
    progressRepo,
    onResetAccountState,
    onApplyCards,
    onApplyReviews,
    onApplyBookmarks,
    onApplyPreferences,
    setErrorMessage,
  ]);

  const ensureSignedIn = useCallback(async (): Promise<User | null> => {
    if (isSandboxMode()) return SANDBOX_USER;
    if (auth.currentUser) return auth.currentUser;
    setErrorMessage(null);
    setNeedsExternalSignInUrl(null);
    try {
      return await signInWithGoogle();
    } catch (err) {
      if (err instanceof SignInPopupFallbackError) {
        setNeedsExternalSignInUrl(err.standaloneUrl);
        setErrorMessage(err.message);
        return null;
      }
      if (isEmbeddedPreview()) {
        setNeedsExternalSignInUrl(getStandaloneBrowserUrl());
      }
      setErrorMessage(formatUserError(err, '登入失敗，請再試一次。'));
      return null;
    }
  }, [setErrorMessage]);

  const handleSignInClick = useCallback(async () => {
    await ensureSignedIn();
  }, [ensureSignedIn]);

  const handleSignOutClick = useCallback(async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setAccessDenied(false);
    if (isSandboxMode()) {
      setStatusMessage('目前為沙盒模式（不需登出正式帳號）。');
      return;
    }
    await signOutUser();
  }, [setErrorMessage, setStatusMessage]);

  return {
    user,
    authReady,
    bootstrapReady,
    accessDenied,
    loadingAccount,
    needsExternalSignInUrl,
    ensureSignedIn,
    refreshAccountData,
    handleSignInClick,
    handleSignOutClick,
  };
}
