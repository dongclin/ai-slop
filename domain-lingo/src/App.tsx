import { lazy, Suspense } from 'react';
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
  const totalActiveCount = app.languageFilteredCards.filter(
    (c) => c.status === 'active'
  ).length;
  const totalAllCardsCount = app.cards.length;

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(app.cards, null, 2)], {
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
        allCards={app.languageFilteredCards}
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
        onSwipe={(outcome, format) => void app.handleSwipe(outcome, format)}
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
            cards={app.cards}
            reviews={app.reviews}
            bookmarkedIds={app.bookmarkedIds}
            speechSupported={app.speechSupported}
            initialLanguage={app.activeLanguage}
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
        quota={localPlayer ? null : app.quota}
        theme={theme}
        onToggleTheme={toggleTheme}
        displayMode={app.displayMode}
        activeLanguage={app.activeLanguage}
        topicSummaries={app.topicSummaries}
        sourceTitles={app.sourceTitles}
        sourceMetadata={app.sourceMetadata}
        archivedSources={app.archivedSources}
        activeTopic={app.activeTopic}
        activeSource={app.activeSource}
        dueCount={app.dueCountForSelection}
        totalActiveCount={totalActiveCount}
        hasAnyCards={totalAllCardsCount > 0}
        bookmarkedCount={app.bookmarkedIds.size}
        sessionLimit={app.sessionLimit}
        spreadsheetId={localPlayer ? '' : app.spreadsheetId}
        spreadsheetUrl={localPlayer ? null : app.spreadsheetUrl}
        lastSyncedAt={localPlayer ? null : app.lastSyncedAt}
        syncing={app.syncing}
        statusMessage={app.statusMessage}
        errorMessage={app.errorMessage}
        needsExternalSignInUrl={app.needsExternalSignInUrl}
        updateAvailable={updateAvailable}
        onApplyUpdate={applyUpdate}
        onClearMessages={app.clearMessages}
        onSelectLanguage={(lang) => {
          app.setActiveLanguage(lang);
          app.setActiveTopic('ALL');
          app.setActiveSource('ALL');
        }}
        onSelectTopic={app.setActiveTopic}
        onSelectSource={app.setActiveSource}
        onChangeSessionLimit={app.setSessionLimit}
        onSaveSpreadsheetId={localPlayer ? undefined : app.handleSaveSpreadsheetId}
        onToggleDisplayMode={(mode) => void app.handleToggleDisplayMode(mode)}
        onStartStudy={(dueOnly, mode) => app.startSession(dueOnly, mode)}
        onOpenVocabBook={() => app.setView('vocab')}
        onSyncSheets={localPlayer ? undefined : () => void app.handleSyncSheets()}
        onExportBackup={localPlayer ? handleExportBackup : undefined}
        onImportPack={app.handleImportPack}
        onIngestYouTube={localPlayer ? undefined : app.handleIngestYouTube}
        onArchiveSource={(title, archived) => void app.handleArchiveSource(title, archived)}
        onDeleteSource={(title) => void app.handleDeleteSource(title)}
        onRenameSource={(oldTitle, newTitle) => app.handleRenameSource(oldTitle, newTitle)}
        onSignIn={() => void app.handleSignInClick()}
        onSignOut={() => void app.handleSignOutClick()}
      />
    </>
  );
}

export default App;
