import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import type {
  Card,
  DisplayMode,
  IngestQuotaStatus,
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
import { clearAccessToken, initGoogleAuth } from '../../services/googleAuth';
import {
  isLocalDevAuthMode,
  subscribeLocalDevAuth,
} from '../../services/localDevAuth';
import type { CardRepository, ProgressRepository } from '../../storage/interface';
import {
  isSandboxMode,
  SANDBOX_INITIAL_QUOTA,
  SANDBOX_USER,
} from '../../storage/sandboxRepo';
import { formatUserError } from './helpers';

export function useAuthBootstrap({
  cardRepo,
  progressRepo,
  onResetAccountState,
  onApplyCards,
  onApplyReviews,
  onApplyBookmarks,
  onApplyQuota,
  onApplyPreferences,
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
  onApplyQuota: (quota: IngestQuotaStatus | null) => void;
  onApplyPreferences: (prefs: {
    displayMode: DisplayMode;
    speechRate: number;
    spreadsheetId: string;
    lastSyncedAt: number | null;
  }) => void;
  onSetNowTick: (now: number) => void;
  setStatusMessage: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMessage: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const [user, setUser] = useState<User | null>(() =>
    isSandboxMode() ? SANDBOX_USER : null
  );
  const [authReady, setAuthReady] = useState(() => isSandboxMode());
  const [accessDenied, setAccessDenied] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [needsExternalSignInUrl, setNeedsExternalSignInUrl] = useState<string | null>(
    null
  );

  useEffect(() => {
    const timer =
      isSandboxMode() || isLocalDevAuthMode()
        ? null
        : window.setTimeout(() => initGoogleAuth(), 400);
    const refreshClock = () => {
      if (document.visibilityState === 'visible') {
        onSetNowTick(Date.now());
      }
    };
    document.addEventListener('visibilitychange', refreshClock);
    window.addEventListener('focus', refreshClock);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshClock);
      window.removeEventListener('focus', refreshClock);
    };
  }, [onSetNowTick]);

  useEffect(() => {
    if (isSandboxMode()) {
      setUser(SANDBOX_USER);
      setAuthReady(true);
      onApplyQuota(SANDBOX_INITIAL_QUOTA);
      const unsubs = [
        cardRepo.subscribeCards(SANDBOX_USER.uid, onApplyCards, () => {}),
        progressRepo.subscribeReviews(SANDBOX_USER.uid, onApplyReviews, () => {}),
        progressRepo.subscribeBookmarks(SANDBOX_USER.uid, onApplyBookmarks, () => {}),
        progressRepo.subscribePreferences(
          SANDBOX_USER.uid,
          (prefs) => {
            if (!prefs) return;
            onApplyPreferences({
              displayMode: prefs.displayMode,
              speechRate: prefs.speechRate || 1.0,
              spreadsheetId: prefs.spreadsheetId || '',
              lastSyncedAt: prefs.lastSyncedAt,
            });
          },
          () => {}
        ),
      ];
      return () => {
        for (const fn of unsubs) fn();
      };
    }

    let cancelled = false;
    let preserveDeniedOnSignOut = false;
    let unsubs: Array<() => void> = [];

    const clearSubs = () => {
      for (const fn of unsubs) fn();
      unsubs = [];
    };

    const subscribeAuth = isLocalDevAuthMode()
      ? subscribeLocalDevAuth
      : (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

    const unsubAuth = subscribeAuth((nextUser) => {
      clearSubs();
      onResetAccountState();
      if (!nextUser && preserveDeniedOnSignOut) {
        preserveDeniedOnSignOut = false;
      } else {
        setAccessDenied(false);
      }
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setLoadingAccount(false);
        clearAccessToken();
        return;
      }

      unsubs = [
        cardRepo.subscribeCards(
          nextUser.uid,
          onApplyCards,
          (err) => setErrorMessage(formatUserError(err, '讀取卡庫失敗，請稍後再試。'))
        ),
        progressRepo.subscribeReviews(
          nextUser.uid,
          onApplyReviews,
          (err) => setErrorMessage(formatUserError(err, '讀取複習進度失敗，請稍後再試。'))
        ),
        progressRepo.subscribeBookmarks(
          nextUser.uid,
          onApplyBookmarks,
          (err) => setErrorMessage(formatUserError(err, '讀取單字本失敗，請稍後再試。'))
        ),
        progressRepo.subscribePreferences(
          nextUser.uid,
          (prefs) => {
            if (!prefs) return;
            onApplyPreferences({
              displayMode: prefs.displayMode,
              speechRate: prefs.speechRate || 1.0,
              spreadsheetId: prefs.spreadsheetId || '',
              lastSyncedAt: prefs.lastSyncedAt,
            });
          },
          (err) => setErrorMessage(formatUserError(err, '讀取偏好設定失敗，請稍後再試。'))
        ),
      ];

      if (typeof nextUser.getIdToken !== 'function') return;

      setLoadingAccount(true);
      void zeroTrustApi
        .bootstrap()
        .then((data) => {
          if (cancelled) return;
          onApplyCards(data.cards);
          const revMap = new Map<string, ReviewRecord>();
          for (const r of data.reviews) revMap.set(r.cardId, r);
          onApplyReviews(revMap);
          onApplyBookmarks(new Set(data.bookmarkedIds));
          onApplyQuota(data.quota);
          if (data.preferences) {
            onApplyPreferences({
              displayMode: data.preferences.displayMode,
              speechRate: data.preferences.speechRate || 1.0,
              spreadsheetId: data.preferences.spreadsheetId || '',
              lastSyncedAt: data.preferences.lastSyncedAt,
            });
          }
        })
        .catch(async (err) => {
          if (cancelled) return;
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
          if (!cancelled) setLoadingAccount(false);
        });
    });

    return () => {
      cancelled = true;
      unsubAuth();
      clearSubs();
    };
  }, [
    cardRepo,
    progressRepo,
    onResetAccountState,
    onApplyCards,
    onApplyReviews,
    onApplyBookmarks,
    onApplyQuota,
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
    accessDenied,
    loadingAccount,
    needsExternalSignInUrl,
    ensureSignedIn,
    handleSignInClick,
    handleSignOutClick,
  };
}
