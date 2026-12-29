import {
  BookMarked,
  Download,
  ExternalLink,
  LogOut,
  Moon,
  Plus,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type {
  ArchivedSourceItem,
  AutomationCardCount,
  AutomationQueueItem,
  DisplayMode,
  InboxSourceGroup,
  SourceMetadata,
  StudyMode,
  TopicSummary,
} from '../domain/types';
import type { ThemeMode } from '../services/theme';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import { HomeHeroCard } from './home/HomeHeroCard';
import { HomeInboxBanner } from './home/HomeInboxBanner';
import { SourceListSection } from './home/SourceListSection';

const ImportDrawer = lazy(() =>
  import('./ImportDrawer').then((m) => ({ default: m.ImportDrawer }))
);
const OnboardingTour = lazy(() =>
  import('./OnboardingTour').then((m) => ({ default: m.OnboardingTour }))
);
const AutomationSettingsDrawer = lazy(() =>
  import('./AutomationSettingsDrawer').then((m) => ({
    default: m.AutomationSettingsDrawer,
  }))
);

export function HomeView({
  userEmail,
  localPlayerMode = false,
  isHydrating = false,
  accessDenied = false,
  theme = 'light',
  onToggleTheme,
  displayMode,
  topicSummaries,
  sourceTitles,
  sourceMetadata,
  archivedSources = [],
  inboxSources = [],
  automationQueue = [],
  automationTopic = 'AI Engineering',
  automationBrief = '',
  automationCardCount = 'auto',
  activeTopic,
  activeSource,
  dueCount,
  totalActiveCount,
  bookmarkedCount,
  sessionLimit,
  statusMessage,
  errorMessage,
  needsExternalSignInUrl,
  updateAvailable = false,
  onApplyUpdate,
  onClearMessages,
  onSelectTopic,
  onSelectSource,
  onChangeSessionLimit,
  onToggleDisplayMode,
  onStartStudy,
  onOpenVocabBook,
  onExportBackup,
  onImportPack,
  onArchiveSource,
  onDeleteSource,
  onRenameSource,
  onAcceptInboxSource,
  onDismissInboxSource,
  onSaveAutomationPreferences,
  onEnqueueYoutubeUrl,
  onCancelQueueItem,
  onRefreshInbox,
  onboardingSeen = true,
  onboardingReady = true,
  onDismissOnboarding,
  onSignIn,
  onSignOut,
}: {
  userEmail: string | null;
  localPlayerMode?: boolean;
  isHydrating?: boolean;
  accessDenied?: boolean;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  displayMode: DisplayMode;
  topicSummaries: TopicSummary[];
  sourceTitles: string[];
  sourceMetadata?: Map<string, SourceMetadata>;
  archivedSources?: ArchivedSourceItem[];
  inboxSources?: InboxSourceGroup[];
  automationQueue?: AutomationQueueItem[];
  automationTopic?: string;
  automationBrief?: string;
  automationCardCount?: AutomationCardCount;
  activeTopic: string;
  activeSource: string;
  dueCount: number;
  totalActiveCount: number;
  bookmarkedCount: number;
  sessionLimit: number;
  statusMessage: string | null;
  errorMessage: string | null;
  needsExternalSignInUrl: string | null;
  updateAvailable?: boolean;
  onApplyUpdate?: () => void;
  onClearMessages?: () => void;
  onSelectTopic: (topic: string) => void;
  onSelectSource: (source: string) => void;
  onChangeSessionLimit: (limit: number) => void;
  onToggleDisplayMode: (mode: DisplayMode) => void;
  onStartStudy: (dueOnly: boolean, mode: StudyMode) => void;
  onOpenVocabBook: () => void;
  onExportBackup?: () => void;
  onImportPack: (raw: string) => Promise<{ count: number; warnings: string[] }>;
  onArchiveSource?: (sourceTitle: string, archived: boolean) => void;
  onDeleteSource?: (sourceTitle: string) => void;
  onRenameSource?: (oldTitle: string, newTitle: string) => Promise<boolean>;
  onAcceptInboxSource?: (sourceTitle: string) => Promise<void> | void;
  onDismissInboxSource?: (sourceTitle: string) => Promise<void> | void;
  onSaveAutomationPreferences?: (
    topic: string,
    brief: string,
    cardCount: AutomationCardCount
  ) => Promise<boolean>;
  onEnqueueYoutubeUrl?: (url: string, topic: string) => Promise<boolean>;
  onCancelQueueItem?: (id: string) => Promise<void> | void;
  onRefreshInbox?: () => Promise<void> | void;
  onboardingSeen?: boolean;
  onboardingReady?: boolean;
  onDismissOnboarding?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const [importOpen, setImportOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [automationOpen, setAutomationOpen] = useState(false);

  const isAuthorizedSession = Boolean(userEmail || localPlayerMode) && !accessDenied;
  const showOnboardingInvite =
    isAuthorizedSession && !isHydrating && onboardingReady && !onboardingSeen;

  useEffect(() => {
    setTourOpen(false);
    setAutomationOpen(false);
  }, [userEmail, accessDenied, localPlayerMode]);

  const handleOpenAutomation = useCallback(() => {
    onClearMessages?.();
    setAutomationOpen(true);
  }, [onClearMessages]);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    if (!onboardingSeen && onboardingReady) {
      onDismissOnboarding?.();
    }
  }, [onboardingReady, onboardingSeen, onDismissOnboarding]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 safe-top safe-bottom">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
              Domain Lingo
            </h1>
            {typeof window !== 'undefined' &&
              window.location.hostname.startsWith('preview---') && (
                <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-300/80 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-500/40">
                  preview
                </span>
              )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleTheme && (
            <button
              type="button"
              aria-label={theme === 'dark' ? '切換為淺色模式' : '切換為深色模式'}
              aria-pressed={theme === 'dark'}
              title={theme === 'dark' ? '切換淺色模式' : '切換深色模式'}
              onClick={onToggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-zinc-700 shadow-2xs transition hover:bg-stone-50 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-amber-300 dark:hover:bg-zinc-800"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          )}

          <button
            type="button"
            aria-label="單字本"
            title="單字本"
            onClick={onOpenVocabBook}
            className="relative inline-flex h-9 items-center justify-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 shadow-2xs transition hover:bg-stone-50 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <BookMarked className="h-4 w-4 text-amber-500" />
            {bookmarkedCount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                {bookmarkedCount}
              </span>
            )}
          </button>

          {!localPlayerMode &&
            (userEmail ? (
              <button
                type="button"
                aria-label="登出"
                onClick={onSignOut}
                title={`已登入 ${userEmail}（點擊登出）`}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 shadow-2xs transition hover:bg-stone-50 active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <GoogleAuthorizeButton onClick={onSignIn} label="登入" compact={true} />
            ))}
        </div>
      </header>

      {/* PWA Update Banner */}
      {updateAvailable && onApplyUpdate && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-sky-900 dark:border-sky-500/30 dark:bg-sky-950/60 dark:text-sky-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            有新版本已就緒
          </span>
          <button
            type="button"
            onClick={onApplyUpdate}
            className="rounded-full bg-sky-700 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-sky-800 active:scale-95"
          >
            立即更新
          </button>
        </div>
      )}

      {/* Alerts */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-800 dark:border-red-500/30 dark:bg-red-950/50 dark:text-red-200"
        >
          <div>
            <p>{errorMessage}</p>
            {needsExternalSignInUrl && (
              <a
                href={needsExternalSignInUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-bold text-red-900 underline dark:text-red-100"
              >
                Open in Browser to Sign In
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {onClearMessages && (
            <button
              type="button"
              aria-label="關閉訊息"
              onClick={onClearMessages}
              className="shrink-0 rounded-full p-0.5 text-red-500 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <span>{statusMessage}</span>
          {onClearMessages && (
            <button
              type="button"
              aria-label="關閉訊息"
              onClick={onClearMessages}
              className="shrink-0 rounded-full p-0.5 text-emerald-600 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* First-Login Opt-In Onboarding Invite Strip */}
      {showOnboardingInvite && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white px-3.5 py-2.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-medium text-zinc-700 dark:text-zinc-200">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="truncate">第一次用？30 秒看懂玩法</span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="rounded-full bg-zinc-900 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-zinc-800 active:scale-95 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              開始導覽
            </button>
            <button
              type="button"
              aria-label="略過導覽"
              onClick={() => onDismissOnboarding?.()}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-stone-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Daily Automation Inbox & Background Queue Banner (hidden when both empty) */}
      {isAuthorizedSession &&
        (inboxSources.length > 0 || automationQueue.length > 0) &&
        onAcceptInboxSource &&
        onDismissInboxSource && (
          <HomeInboxBanner
            inboxSources={inboxSources}
            queueItems={automationQueue}
            onAccept={onAcceptInboxSource}
            onDismiss={onDismissInboxSource}
            onCancelQueue={onCancelQueueItem}
            onRefreshQueue={onRefreshInbox}
            onOpenSettings={
              onSaveAutomationPreferences
                ? handleOpenAutomation
                : undefined
            }
          />
        )}

      {/* Hero Study Card / Empty State */}
      <HomeHeroCard
        userEmail={localPlayerMode ? 'local-player' : userEmail}
        isHydrating={isHydrating}
        accessDenied={accessDenied}
        activeTopic={activeTopic}
        activeSource={activeSource}
        dueCount={dueCount}
        totalActiveCount={totalActiveCount}
        displayMode={displayMode}
        sessionLimit={sessionLimit}
        onClearFilter={() => {
          onSelectTopic('ALL');
          onSelectSource('ALL');
        }}
        onChangeSessionLimit={onChangeSessionLimit}
        onToggleDisplayMode={onToggleDisplayMode}
        onStartStudy={onStartStudy}
        onOpenImport={() => setImportOpen(true)}
        onSignIn={onSignIn}
        onSignOut={onSignOut}
      />

      {/* Primary Add Material + Daily Recommendation Row */}
      {isAuthorizedSession && totalActiveCount > 0 && (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-stone-200/90 bg-white px-4 text-sm font-bold text-zinc-900 shadow-2xs transition hover:bg-stone-50 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="truncate">新增教材</span>
          </button>
          {onSaveAutomationPreferences && (
            <button
              type="button"
              onClick={handleOpenAutomation}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-stone-200/90 bg-white px-3.5 text-xs font-bold text-zinc-700 shadow-2xs transition hover:bg-stone-50 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>每日推薦</span>
            </button>
          )}
        </div>
      )}

      {/* Domain Topic Filter */}
      {totalActiveCount > 0 && (
        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold tracking-wider text-stone-500 uppercase dark:text-zinc-400">
              領域主題
            </h2>
            <span className="text-xs text-stone-400 dark:text-zinc-500">共 {totalActiveCount} 張</span>
          </div>

          <div className="relative -mx-1 px-1">
            <div
              role="group"
              aria-label="領域主題篩選"
              className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 pr-7"
            >
              <button
                type="button"
                onClick={() => {
                  onSelectTopic('ALL');
                  onSelectSource('ALL');
                }}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  activeTopic === 'ALL'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                全部領域
              </button>

              {topicSummaries.map((item) => (
                <button
                  key={item.topic}
                  type="button"
                  onClick={() => {
                    onSelectTopic(item.topic);
                    onSelectSource('ALL');
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                    activeTopic === item.topic
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>{item.topic}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      activeTopic === item.topic
                        ? 'bg-zinc-700 text-zinc-100 dark:bg-zinc-300 dark:text-zinc-900'
                        : 'bg-stone-100 text-stone-500 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}
                  >
                    {item.dueCount}
                  </span>
                </button>
              ))}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#F6F4EE] to-transparent dark:from-[#121210]"
            />
          </div>
        </section>
      )}

      {/* Source Materials (Rename / Archive / Delete) & Archived Section */}
      <SourceListSection
        sourceTitles={sourceTitles}
        sourceMetadata={sourceMetadata}
        archivedSources={archivedSources}
        activeSource={activeSource}
        onSelectSource={onSelectSource}
        onArchiveSource={onArchiveSource}
        onDeleteSource={onDeleteSource}
        onRenameSource={onRenameSource}
      />

      {/* Subtle Secondary Backup Action (Cloud Run & Local Player) */}
      {onExportBackup && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-stone-500 transition hover:bg-stone-200/60 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            匯出目前詞庫（JSON）
          </button>
        </div>
      )}

      {/* YouTube Embedded Player & Study Compliance Disclosure */}
      <footer
        className={`${
          onExportBackup ? 'mt-3' : 'mt-6'
        } border-t border-stone-200/70 pt-3 text-center text-[10px] leading-relaxed text-stone-400 dark:border-zinc-800 dark:text-zinc-500`}
      >
        <p>
          影片片段透過 YouTube 隱私強化播放器內嵌，僅供個人語言學習筆記使用，請尊重原創作者著作權。
        </p>
        <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-stone-600 dark:hover:text-zinc-300"
          >
            YouTube 服務條款
          </a>
          <span>·</span>
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-stone-600 dark:hover:text-zinc-300"
          >
            Google 隱私權政策
          </a>
          {isAuthorizedSession && (
            <>
              <span>·</span>
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="underline hover:text-stone-600 dark:hover:text-zinc-300"
              >
                使用導覽
              </button>
              {onSaveAutomationPreferences && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={handleOpenAutomation}
                    className="underline hover:text-stone-600 dark:hover:text-zinc-300"
                  >
                    每日推薦
                  </button>
                </>
              )}
            </>
          )}
        </p>
        <p className="mt-2 text-[10px] font-medium text-stone-400/90 dark:text-zinc-500">
          Domain Lingo v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.10.0'}
          {localPlayerMode ? ' · Local' : userEmail ? ` · ${userEmail.split('@')[0]}` : ''}
        </p>
      </footer>

      {importOpen && (
        <Suspense fallback={null}>
          <ImportDrawer
            open={importOpen}
            existingTopics={topicSummaries.map((t) => t.topic)}
            onClose={() => setImportOpen(false)}
            onImport={onImportPack}
          />
        </Suspense>
      )}

      {tourOpen && (
        <Suspense fallback={null}>
          <OnboardingTour
            open={tourOpen}
            hasCards={totalActiveCount > 0}
            onClose={handleCloseTour}
            onOpenImport={() => setImportOpen(true)}
          />
        </Suspense>
      )}

      {automationOpen && onSaveAutomationPreferences && (
        <Suspense fallback={null}>
          <AutomationSettingsDrawer
            open={automationOpen}
            topic={automationTopic}
            brief={automationBrief}
            cardCount={automationCardCount}
            existingTopics={topicSummaries.map((t) => t.topic)}
            errorMessage={errorMessage}
            onClose={() => setAutomationOpen(false)}
            onSave={onSaveAutomationPreferences}
            onEnqueueUrl={onEnqueueYoutubeUrl}
          />
        </Suspense>
      )}
    </div>
  );
}
