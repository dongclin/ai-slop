import { useCallback, useMemo, useRef, useState } from 'react';
import type {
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
  displayMode: 'compact',
  speechRate: 1.0,
  onboardingSeen: false,
};

export function useStudyApp() {
  const container = useMemo(() => getAppContainer(), []);

  const [cards, setCards] = useState<Card[]>([]);
  const [reviews, setReviews] = useState<Map<string, ReviewRecord>>(new Map());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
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
    }) => {
      setPreferences({
        displayMode: prefs.displayMode,
        speechRate: prefs.speechRate,
        onboardingSeen: prefs.onboardingSeen === true,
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
    onSetNowTick: setNowTick,
    setStatusMessage,
    setErrorMessage,
  });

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
    handleSignInClick: authState.handleSignInClick,
    handleSignOutClick: authState.handleSignOutClick,
    cards,
    reviews,
    bookmarkedIds,
    displayMode: preferences.displayMode,
    studyMode,
    setStudyMode,
    speechRate: preferences.speechRate,
    onboardingSeen: preferences.onboardingSeen,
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
