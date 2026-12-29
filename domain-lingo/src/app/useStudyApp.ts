import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AutomationQueueItem,
  Card,
  DisplayMode,
  ReviewRecord,
  StudyMode,
} from '../domain/types';
import { getAppContainer } from './container';
import { formatUserError, type UndoSnapshot } from './hooks/helpers';
import { useAuthBootstrap } from './hooks/useAuthBootstrap';
import { useDeckSelectors } from './hooks/useDeckSelectors';
import {
  type AppPreferencesState,
  usePreferencesAndImport,
} from './hooks/usePreferencesAndImport';
import { useSourceActions } from './hooks/useSourceActions';
import { useStudySession } from './hooks/useStudySession';

export { formatUserError, type UndoSnapshot };

const DEFAULT_PREFERENCES: AppPreferencesState = {
  displayMode: 'detail',
  speechRate: 1.0,
  onboardingSeen: false,
  automationTopic: 'AI Engineering',
  automationBrief: '',
  automationCardCount: 'auto',
};

export function useStudyApp() {
  const container = useMemo(() => getAppContainer(), []);

  const [cards, setCards] = useState<Card[]>([]);
  const [reviews, setReviews] = useState<Map<string, ReviewRecord>>(new Map());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [automationEnabled, setAutomationEnabled] = useState(false);
  const [automationQueue, setAutomationQueue] = useState<AutomationQueueItem[]>([]);
  const [preferences, setPreferences] =
    useState<AppPreferencesState>(DEFAULT_PREFERENCES);
  const [studyMode, setStudyMode] = useState<StudyMode>('auto');

  const [activeTopic, setActiveTopic] = useState<string>('ALL');
  const [activeSource, setActiveSource] = useState<string>('ALL');
  const [sessionLimit, setSessionLimit] = useState<number>(20);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [view, setView] = useState<'home' | 'study' | 'vocab'>('home');

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetSessionRef = useRef<() => void>(() => {});

  const handleResetAccountState = useCallback(() => {
    setCards([]);
    setReviews(new Map());
    setBookmarkedIds(new Set());
    setAutomationEnabled(false);
    setAutomationQueue([]);
    setPreferences(DEFAULT_PREFERENCES);
    setActiveTopic('ALL');
    setActiveSource('ALL');
    resetSessionRef.current();
    setView('home');
    setErrorMessage(null);
    setStatusMessage(null);
  }, []);

  const handleApplyPreferences = useCallback(
    (prefs: {
      displayMode: DisplayMode;
      speechRate: number;
      onboardingSeen?: boolean;
      automationTopic?: string;
      automationBrief?: string;
      automationCardCount?: 'auto' | number;
    }) => {
      setPreferences({
        displayMode: prefs.displayMode,
        speechRate: prefs.speechRate,
        onboardingSeen: prefs.onboardingSeen === true,
        automationTopic:
          prefs.automationTopic?.trim() || DEFAULT_PREFERENCES.automationTopic,
        automationBrief: prefs.automationBrief ?? '',
        automationCardCount:
          prefs.automationCardCount ?? DEFAULT_PREFERENCES.automationCardCount,
      });
    },
    []
  );

  const authState = useAuthBootstrap({
    cardRepo: container.cardRepo,
    progressRepo: container.progressRepo,
    onResetAccountState: handleResetAccountState,
    onApplyCards: setCards,
    onApplyReviews: setReviews,
    onApplyBookmarks: setBookmarkedIds,
    onApplyPreferences: handleApplyPreferences,
    onApplyQueue: setAutomationQueue,
    onApplyAutomationEnabled: setAutomationEnabled,
    onSetNowTick: setNowTick,
    setStatusMessage,
    setErrorMessage,
  });

  // Silently sync queue -> inbox transitions on Home when the user returns to the app with pending jobs
  const hasPendingQueue = automationQueue.some(
    (item) => item.status === 'queued' || item.status === 'processing'
  );
  useEffect(() => {
    if (!hasPendingQueue || view !== 'home' || authState.loadingAccount) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void authState.refreshAccountData(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [authState.loadingAccount, authState.refreshAccountData, hasPendingQueue, view]);

  const selectors = useDeckSelectors({
    cards,
    reviews,
    activeTopic,
    activeSource,
    nowTick,
    scheduler: container.scheduler,
  });

  const session = useStudySession({
    cards,
    languageFilteredCards: selectors.languageFilteredCards,
    reviews,
    bookmarkedIds,
    activeTopic,
    activeSource,
    sessionLimit,
    speechRate: preferences.speechRate,
    scheduler: container.scheduler,
    speech: container.speech,
    progressRepo: container.progressRepo,
    setReviews,
    setStudyMode,
    setNowTick,
    setView,
    setErrorMessage,
  });
  resetSessionRef.current = session.resetSession;

  const prefsAndImport = usePreferencesAndImport({
    cardRepo: container.cardRepo,
    progressRepo: container.progressRepo,
    ingestors: container.ingestors,
    ensureSignedIn: authState.ensureSignedIn,
    preferences,
    bookmarkedIds,
    setCards,
    setBookmarkedIds,
    setPreferences,
    setStatusMessage,
    setErrorMessage,
  });

  const sourceActions = useSourceActions({
    ensureSignedIn: authState.ensureSignedIn,
    activeSource,
    setCards,
    setReviews,
    setBookmarkedIds,
    setAutomationQueue,
    setActiveSource,
    setStatusMessage,
    setErrorMessage,
    formatUserError,
  });

  const clearMessages = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  return {
    user: authState.user,
    authReady: authState.authReady,
    bootstrapReady: authState.bootstrapReady,
    accessDenied: authState.accessDenied,
    loadingAccount: authState.loadingAccount,
    needsExternalSignInUrl: authState.needsExternalSignInUrl,
    refreshAccountData: authState.refreshAccountData,
    handleSignInClick: authState.handleSignInClick,
    handleSignOutClick: authState.handleSignOutClick,
    cards,
    reviews,
    bookmarkedIds,
    automationEnabled,
    automationQueue,
    displayMode: preferences.displayMode,
    studyMode,
    setStudyMode,
    speechRate: preferences.speechRate,
    onboardingSeen: preferences.onboardingSeen,
    automationTopic: preferences.automationTopic,
    automationBrief: preferences.automationBrief,
    automationCardCount: preferences.automationCardCount,
    activeTopic,
    setActiveTopic,
    activeSource,
    setActiveSource,
    sessionLimit,
    setSessionLimit,
    view,
    setView,
    statusMessage,
    errorMessage,
    clearMessages,
    speechSupported: container.speech.isSupported(),
    ...selectors,
    ...session,
    ...prefsAndImport,
    ...sourceActions,
  };
}
