import { useCallback, useMemo, useRef, useState } from 'react';
import type {
  Card,
  CardLanguage,
  DisplayMode,
  IngestQuotaStatus,
  ReviewRecord,
  StudyMode,
} from '../domain/types';
import { isWorkspaceAuthConfigured } from '../services/googleAuth';
import {
  isSandboxMode,
  resolveSandboxDefaultLanguage,
} from '../storage/sandboxRepo';
import { getAppContainer } from './container';
import { formatUserError, type UndoSnapshot } from './hooks/helpers';
import { useAuthBootstrap } from './hooks/useAuthBootstrap';
import { useDeckSelectors } from './hooks/useDeckSelectors';
import { usePreferencesAndImport } from './hooks/usePreferencesAndImport';
import { useSourceActions } from './hooks/useSourceActions';
import { useStudySession } from './hooks/useStudySession';

export { formatUserError, type UndoSnapshot };

export function useStudyApp() {
  const container = useMemo(() => getAppContainer(), []);

  const [cards, setCards] = useState<Card[]>([]);
  const [reviews, setReviews] = useState<Map<string, ReviewRecord>>(new Map());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [quota, setQuota] = useState<IngestQuotaStatus | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('compact');
  const [studyMode, setStudyMode] = useState<StudyMode>('auto');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [spreadsheetId, setSpreadsheetId] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const [activeLanguage, setActiveLanguage] = useState<CardLanguage>(() =>
    isSandboxMode() ? resolveSandboxDefaultLanguage() : 'en'
  );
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
    setQuota(null);
    setSpreadsheetId('');
    setLastSyncedAt(null);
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
      spreadsheetId: string;
      lastSyncedAt: number | null;
    }) => {
      setDisplayMode(prefs.displayMode);
      setSpeechRate(prefs.speechRate);
      setSpreadsheetId(prefs.spreadsheetId);
      setLastSyncedAt(prefs.lastSyncedAt);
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
    onApplyQuota: setQuota,
    onApplyPreferences: handleApplyPreferences,
    onSetNowTick: setNowTick,
    setStatusMessage,
    setErrorMessage,
  });

  const selectors = useDeckSelectors({
    cards,
    reviews,
    activeLanguage,
    activeTopic,
    activeSource,
    nowTick,
    spreadsheetId,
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
    speechRate,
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
    createSheetsSource: container.createSheetsSource,
    ensureSignedIn: authState.ensureSignedIn,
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
  });

  const sourceActions = useSourceActions({
    ensureSignedIn: authState.ensureSignedIn,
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
  });

  const clearMessages = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  return {
    user: authState.user,
    authReady: authState.authReady,
    accessDenied: authState.accessDenied,
    loadingAccount: authState.loadingAccount,
    needsExternalSignInUrl: authState.needsExternalSignInUrl,
    handleSignInClick: authState.handleSignInClick,
    handleSignOutClick: authState.handleSignOutClick,
    cards,
    reviews,
    bookmarkedIds,
    quota,
    displayMode,
    studyMode,
    setStudyMode,
    speechRate,
    spreadsheetId,
    lastSyncedAt,
    activeLanguage,
    setActiveLanguage,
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
    workspaceConfigured: isWorkspaceAuthConfigured(),
    ...selectors,
    ...session,
    ...prefsAndImport,
    ...sourceActions,
  };
}
