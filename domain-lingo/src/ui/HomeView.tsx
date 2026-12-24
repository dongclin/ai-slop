import {
  AlertTriangle,
  BookMarked,
  ExternalLink,
  LogOut,
  Sparkles,
  X,
} from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type {
  CardLanguage,
  DisplayMode,
  IngestQuotaStatus,
  StudyMode,
  TopicSummary,
  YouTubeIngestRequest,
  YouTubeIngestResponse,
} from '../domain/types';
import { GoogleAuthorizeButton } from './GoogleAuthorizeButton';
import { CardBankSection } from './home/CardBankSection';
import { HomeHeroCard } from './home/HomeHeroCard';
import { SourceListSection } from './home/SourceListSection';

const ImportDrawer = lazy(() =>
  import('./ImportDrawer').then((m) => ({ default: m.ImportDrawer }))
);

export function HomeView({
  userEmail,
  isHydrating = false,
  accessDenied = false,
  quota = null,
  displayMode,
  activeLanguage = 'en',
  topicSummaries,
  sourceTitles,
  sourceMetadata,
  archivedSources = [],
  activeTopic,
  activeSource,
  dueCount,
  totalActiveCount,
  hasAnyCards = false,
  bookmarkedCount,
  sessionLimit,
  spreadsheetId = '',
  spreadsheetUrl = null,
  lastSyncedAt,
  syncing,
  statusMessage,
  errorMessage,
  needsExternalSignInUrl,
  updateAvailable = false,
  onApplyUpdate,
  onClearMessages,
  onSelectLanguage,
  onSelectTopic,
  onSelectSource,
  onChangeSessionLimit,
  onSaveSpreadsheetId,
  onToggleDisplayMode,
  onStartStudy,
  onOpenVocabBook,
  onSyncSheets,
  onImportPack,
  onIngestYouTube,
  onArchiveSource,
  onDeleteSource,
  onRenameSource,
  onSignIn,
  onSignOut,
}: {
  userEmail: string | null;
  isHydrating?: boolean;
  accessDenied?: boolean;
  quota?: IngestQuotaStatus | null;
  displayMode: DisplayMode;
  activeLanguage?: CardLanguage;
  topicSummaries: TopicSummary[];
  sourceTitles: string[];
  sourceMetadata?: Map<string, { count: number; language: CardLanguage }>;
  archivedSources?: Array<{ title: string; count: number; language: CardLanguage }>;
  activeTopic: string;
  activeSource: string;
  dueCount: number;
  totalActiveCount: number;
  hasAnyCards?: boolean;
  bookmarkedCount: number;
  sessionLimit: number;
  spreadsheetId?: string;
  spreadsheetUrl?: string | null;
  lastSyncedAt: number | null;
  syncing: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  needsExternalSignInUrl: string | null;
  updateAvailable?: boolean;
  onApplyUpdate?: () => void;
  onClearMessages?: () => void;
  onSelectLanguage?: (lang: CardLanguage) => void;
  onSelectTopic: (topic: string) => void;
  onSelectSource: (source: string) => void;
  onChangeSessionLimit: (limit: number) => void;
  onSaveSpreadsheetId?: (rawUrlOrId: string) => Promise<boolean>;
  onToggleDisplayMode: (mode: DisplayMode) => void;
  onStartStudy: (dueOnly: boolean, mode: StudyMode) => void;
  onOpenVocabBook: () => void;
  onSyncSheets: () => void;
  onImportPack: (raw: string) => Promise<{ count: number; warnings: string[] }>;
  onIngestYouTube?: (req: YouTubeIngestRequest) => Promise<YouTubeIngestResponse>;
  onArchiveSource?: (sourceTitle: string, archived: boolean) => void;
  onDeleteSource?: (sourceTitle: string) => void;
  onRenameSource?: (oldTitle: string, newTitle: string) => Promise<boolean>;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 safe-top safe-bottom">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="whitespace-nowrap text-2xl font-extrabold tracking-tight text-zinc-900">
              Domain Lingo
            </h1>
            <span className="shrink-0 rounded-full bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600">
              v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.2.0'}
            </span>
            {typeof window !== 'undefined' &&
              window.location.hostname.startsWith('preview---') && (
                <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-300/80">
                  preview
                </span>
              )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="單字本"
            title="單字本"
            onClick={onOpenVocabBook}
            className="relative inline-flex h-9 items-center justify-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 shadow-2xs transition hover:bg-stone-50 active:scale-95"
          >
            <BookMarked className="h-4 w-4 text-amber-500" />
            {bookmarkedCount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                {bookmarkedCount}
              </span>
            )}
          </button>

          {userEmail ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`已登入 ${userEmail}`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-stone-200 bg-white px-3 text-xs font-medium text-stone-600 shadow-2xs hover:bg-stone-50"
            >
              <span className="max-w-[84px] truncate">{userEmail.split('@')[0]}</span>
              <LogOut className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : (
            <GoogleAuthorizeButton onClick={onSignIn} label="登入" compact={true} />
          )}
        </div>
      </header>

      {/* PWA Update Banner */}
      {updateAvailable && onApplyUpdate && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-medium text-sky-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-sky-600" />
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

      {/* Monthly Quota Hard-Stop Alert */}
      {quota?.monthlyBlocked && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">本月 AI 影片生成額度已達上限</p>
            <p className="mt-0.5 text-amber-800">
              本月已達 {quota.monthlyVideos}/{quota.monthlyMaxVideos}{' '}
              支影片或預算上限，系統已自動停止新的 YouTube 轉卡請求。既有字卡與複習功能仍可正常使用。
            </p>
          </div>
        </div>
      )}

      {/* Alerts */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-800"
        >
          <div>
            <p>{errorMessage}</p>
            {needsExternalSignInUrl && (
              <a
                href={needsExternalSignInUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-bold text-red-900 underline"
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
              className="shrink-0 rounded-full p-0.5 text-red-500 hover:bg-red-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <span>{statusMessage}</span>
          {onClearMessages && (
            <button
              type="button"
              aria-label="關閉訊息"
              onClick={onClearMessages}
              className="shrink-0 rounded-full p-0.5 text-emerald-600 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 2-Way Language Workspace Switcher */}
      {userEmail && !accessDenied && onSelectLanguage && (
        <section className="mb-4">
          <div
            role="group"
            aria-label="教材語言切換"
            className="grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-200/75 p-1 text-xs font-semibold"
          >
            {(
              [
                { value: 'en', label: '🇺🇸 英文教材' },
                { value: 'ja', label: '🇯🇵 日文教材' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={activeLanguage === opt.value}
                onClick={() => onSelectLanguage(opt.value)}
                className={`rounded-xl py-2 transition ${
                  activeLanguage === opt.value
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-stone-600 hover:text-zinc-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Hero Study Card / Empty State */}
      <HomeHeroCard
        userEmail={userEmail}
        isHydrating={isHydrating}
        accessDenied={accessDenied}
        hasAnyCards={hasAnyCards}
        activeLanguage={activeLanguage}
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

      {/* Domain Topic Filter */}
      {totalActiveCount > 0 && (
        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold tracking-wider text-stone-500 uppercase">
              領域主題
            </h2>
            <span className="text-xs text-stone-400">共 {totalActiveCount} 張</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectTopic('ALL');
                onSelectSource('ALL');
              }}
              className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                activeTopic === 'ALL'
                  ? 'bg-zinc-900 text-white'
                  : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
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
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  activeTopic === item.topic
                    ? 'bg-zinc-900 text-white'
                    : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <span>{item.topic}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    activeTopic === item.topic
                      ? 'bg-zinc-700 text-zinc-100'
                      : 'bg-stone-100 text-stone-500'
                  }`}
                >
                  {item.dueCount}
                </span>
              </button>
            ))}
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

      {/* Card Bank Management & Weekly Quota Hint */}
      <CardBankSection
        spreadsheetId={spreadsheetId}
        spreadsheetUrl={spreadsheetUrl}
        lastSyncedAt={lastSyncedAt}
        syncing={syncing}
        quota={quota}
        onSaveSpreadsheetId={onSaveSpreadsheetId}
        onSyncSheets={onSyncSheets}
        onOpenImport={() => setImportOpen(true)}
      />

      {/* YouTube Embedded Player & Study Compliance Disclosure */}
      <footer className="mt-6 border-t border-stone-200/70 pt-3 text-center text-[10px] leading-relaxed text-stone-400">
        <p>
          影片片段透過 YouTube 隱私強化播放器內嵌，僅供個人語言學習筆記使用，請尊重原創作者著作權。
        </p>
        <p className="mt-1 flex items-center justify-center gap-2">
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-stone-600"
          >
            YouTube 服務條款
          </a>
          <span>·</span>
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-stone-600"
          >
            Google 隱私權政策
          </a>
        </p>
      </footer>

      {importOpen && (
        <Suspense fallback={null}>
          <ImportDrawer
            open={importOpen}
            quota={quota}
            defaultLanguage={activeLanguage === 'ja' ? 'ja' : 'en'}
            existingTopics={topicSummaries.map((t) => t.topic)}
            onClose={() => setImportOpen(false)}
            onImport={onImportPack}
            onIngestYouTube={onIngestYouTube}
          />
        </Suspense>
      )}
    </div>
  );
}
