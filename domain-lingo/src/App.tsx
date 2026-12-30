import { lazy, Suspense, useMemo } from 'react';
import { useStudyApp } from './app/useStudyApp';
import {
  getActiveLocalDevPersonaId,
  isLocalDevAuthMode,
  LOCAL_DEV_PERSONAS,
  setLocalDevPersona,
  type LocalDevPersonaId,
} from './services/localDevAuth';
import { usePwaUpdate } from './services/pwaUpdate';
import { useTheme } from './services/theme';
import { isLocalPlayerMode, isSandboxMode } from './storage/sandboxRepo';
import { HomeView } from './ui/HomeView';
import { StudyView } from './ui/StudyView';

const VocabBookView = lazy(() =>
  import('./ui/VocabBookView').then((m) => ({ default: m.VocabBookView }))
);

function SandboxBanner() {
  if (isLocalDevAuthMode()) {
    const active = getActiveLocalDevPersonaId();
    return (
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-1.5 bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-zinc-950 shadow-xs">
        <span>🧪 Local Staging (Zero-GCP · Express BFF)</span>
        <span className="text-zinc-800/70">|</span>
        {(Object.keys(LOCAL_DEV_PERSONAS) as LocalDevPersonaId[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setLocalDevPersona(id)}
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
              active === id
                ? 'bg-zinc-900 text-white'
                : 'bg-white/75 text-zinc-900 hover:bg-white'
            }`}
          >
            {LOCAL_DEV_PERSONAS[id].label}
          </button>
        ))}
      </div>
    );
  }
  if (!isSandboxMode() || isLocalPlayerMode()) return null;
  return (
    <div className="sticky top-0 z-50 w-full bg-amber-500 px-3 py-1.5 text-center text-[11px] font-bold text-zinc-950 shadow-xs">
      🧪 Domain Lingo 完整 App 沙盒預覽（模擬資料・未連線正式資料庫）
    </div>
  );
}

export function App() {
  const app = useStudyApp();
  const { updateAvailable, applyUpdate } = usePwaUpdate();
  const { theme, toggleTheme } = useTheme();
  const localPlayer = isLocalPlayerMode();
  const showAutomation = !localPlayer && app.automationEnabled;
  const libraryCards = useMemo(
    () => app.cards.filter((c) => c.status !== 'inbox'),
    [app.cards]
  );
  const totalActiveCount = app.languageFilteredCards.filter(
    (c) => c.status === 'active'
  ).length;

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(libraryCards, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `domain-lingo-cards-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (app.view === 'study') {
    return (
      <>
        <SandboxBanner />
        <StudyView
        queue={app.sessionQueue}
        allCards={libraryCards}
        reviews={app.reviews}
        turnNonce={app.turnNonce}
        completedCount={app.sessionCompleted}
        totalCount={app.sessionTotal}
        displayMode={app.displayMode}
        studyMode={app.studyMode}
        speechRate={app.speechRate}
        speechSupported={app.speechSupported}
        canUndo={app.canUndo}
        undoToast={app.undoToast}
        bookmarkedIds={app.bookmarkedIds}
        errorMessage={app.errorMessage}
        needsExternalSignInUrl={app.needsExternalSignInUrl}
        onBack={() => app.setView('home')}
        onToggleDisplayMode={(mode) => void app.handleToggleDisplayMode(mode)}
        onToggleStudyMode={(mode) => app.setStudyMode(mode)}
        onToggleSpeechRate={() => void app.handleToggleSpeechRate()}
        onToggleBookmark={(cardId) => void app.handleToggleBookmark(cardId)}
        onSwipe={(outcome, format, meta) => void app.handleSwipe(outcome, format, meta)}
        onUndo={() => void app.handleUndo()}
        onSpeak={app.handleSpeak}
        onRestart={() => app.startSession(false)}
        />
      </>
    );
  }

  if (app.view === 'vocab') {
    return (
      <>
        <SandboxBanner />
        <Suspense
          fallback={
            <div className="mx-auto flex min-h-dvh w-full max-w-md items-center justify-center text-xs font-medium text-stone-500 dark:text-zinc-400">
              載入單字本中...
            </div>
          }
        >
          <VocabBookView
            cards={libraryCards}
            reviews={app.reviews}
            bookmarkedIds={app.bookmarkedIds}
            speechSupported={app.speechSupported}
            onBack={() => app.setView('home')}
            onToggleBookmark={(cardId) => void app.handleToggleBookmark(cardId)}
            onSpeak={app.handleSpeak}
            onStudyStarred={() => app.startStarredSession('auto')}
          />
        </Suspense>
      </>
    );
  }

  return (
    <>
      <SandboxBanner />
      <HomeView
        userEmail={localPlayer ? null : (app.user?.email ?? null)}
        localPlayerMode={localPlayer}
        isHydrating={!app.authReady || app.loadingAccount}
        accessDenied={app.accessDenied}
        theme={theme}
        onToggleTheme={toggleTheme}
        displayMode={app.displayMode}
        topicSummaries={app.topicSummaries}
        sourceTitles={app.sourceTitles}
        sourceMetadata={app.sourceMetadata}
        archivedSources={app.archivedSources}
        inboxSources={showAutomation ? app.inboxSources : []}
        automationQueue={showAutomation ? app.automationQueue : []}
        automationTopic={app.automationTopic}
        automationBrief={app.automationBrief}
        automationCardCount={app.automationCardCount}
        activeTopic={app.activeTopic}
        activeSource={app.activeSource}
        dueCount={app.dueCountForSelection}
        totalActiveCount={totalActiveCount}
        bookmarkedCount={app.bookmarkedIds.size}
        sessionLimit={app.sessionLimit}
        statusMessage={app.statusMessage}
        errorMessage={app.errorMessage}
        needsExternalSignInUrl={app.needsExternalSignInUrl}
        updateAvailable={updateAvailable}
        onApplyUpdate={applyUpdate}
        onClearMessages={app.clearMessages}
        onSelectTopic={app.setActiveTopic}
        onSelectSource={app.setActiveSource}
        onChangeSessionLimit={app.setSessionLimit}
        onToggleDisplayMode={(mode) => void app.handleToggleDisplayMode(mode)}
        onStartStudy={(dueOnly, mode) => app.startSession(dueOnly, mode)}
        onOpenVocabBook={() => app.setView('vocab')}
        onExportBackup={libraryCards.length > 0 ? handleExportBackup : undefined}
        onImportPack={app.handleImportPack}
        onArchiveSource={(title, archived) => void app.handleArchiveSource(title, archived)}
        onDeleteSource={(title) => void app.handleDeleteSource(title)}
        onRenameSource={(oldTitle, newTitle) => app.handleRenameSource(oldTitle, newTitle)}
        onAcceptInboxSource={
          showAutomation ? (title) => app.handleAcceptInboxSource(title) : undefined
        }
        onDismissInboxSource={
          showAutomation ? (title) => app.handleDismissInboxSource(title) : undefined
        }
        onSaveAutomationPreferences={
          showAutomation
            ? (topic, brief, cardCount) =>
                app.handleSaveAutomationPreferences(topic, brief, cardCount)
            : undefined
        }
        onEnqueueYoutubeUrl={
          showAutomation
            ? (url, topic) => app.handleEnqueueYoutubeUrl(url, topic)
            : undefined
        }
        onCancelQueueItem={
          showAutomation ? (id) => app.handleCancelQueueItem(id) : undefined
        }
        onRefreshInbox={
          showAutomation ? () => app.refreshAccountData(true) : undefined
        }
        onboardingSeen={app.onboardingSeen}
        onboardingReady={app.bootstrapReady}
        onDismissOnboarding={() => void app.handleDismissOnboarding()}
        onSignIn={() => void app.handleSignInClick()}
        onSignOut={() => void app.handleSignOutClick()}
      />
    </>
  );
}

export default App;
