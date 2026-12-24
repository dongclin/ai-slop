import { ListChecks, LogOut, Play, Plus } from 'lucide-react';
import type { CardLanguage, DisplayMode, StudyMode } from '../../domain/types';
import { ModeToggle } from '../ModeToggle';

export function HomeHeroCard({
  userEmail,
  isHydrating = false,
  accessDenied,
  hasAnyCards,
  activeLanguage,
  activeTopic,
  activeSource,
  dueCount,
  totalActiveCount,
  displayMode,
  sessionLimit,
  onClearFilter,
  onChangeSessionLimit,
  onToggleDisplayMode,
  onStartStudy,
  onOpenImport,
  onSignIn,
  onSignOut,
}: {
  userEmail: string | null;
  isHydrating?: boolean;
  accessDenied: boolean;
  hasAnyCards: boolean;
  activeLanguage: CardLanguage;
  activeTopic: string;
  activeSource: string;
  dueCount: number;
  totalActiveCount: number;
  displayMode: DisplayMode;
  sessionLimit: number;
  onClearFilter: () => void;
  onChangeSessionLimit: (limit: number) => void;
  onToggleDisplayMode: (mode: DisplayMode) => void;
  onStartStudy: (dueOnly: boolean, mode: StudyMode) => void;
  onOpenImport: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  if (isHydrating) {
    return (
      <section
        aria-busy="true"
        aria-label="載入個人詞庫中"
        className="rounded-[28px] bg-zinc-900 p-6 text-white shadow-[0_18px_40px_-18px_rgba(24,24,27,0.55)] dark:border dark:border-zinc-800"
      >
        <div className="space-y-3 animate-pulse">
          <div className="h-3 w-28 rounded-full bg-zinc-700" />
          <div className="h-7 w-44 rounded-xl bg-zinc-800" />
          <div className="h-10 w-full rounded-2xl bg-zinc-800/80" />
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="h-12 rounded-2xl bg-zinc-800" />
            <div className="h-12 rounded-2xl bg-zinc-800" />
          </div>
        </div>
        <p className="mt-3 text-center text-[11px] font-medium text-zinc-400">
          正在同步你的個人詞庫...
        </p>
      </section>
    );
  }

  if (totalActiveCount === 0) {
    return (
      <section className="rounded-[28px] bg-zinc-900 p-6 text-white shadow-[0_18px_40px_-18px_rgba(24,24,27,0.55)] dark:border dark:border-zinc-800">
        <p className="text-xs font-semibold tracking-wider text-emerald-400 uppercase">
          {accessDenied
            ? 'Zero-Trust 白名單保護'
            : userEmail
              ? hasAnyCards
                ? activeLanguage === 'ja'
                  ? '🇯🇵 日文工作區'
                  : '🇺🇸 英文工作區'
                : '個人獨立空間已就緒'
              : '獨立帳號・專屬詞庫'}
        </p>
        <h2 className="mt-1.5 text-xl font-extrabold tracking-tight">
          {accessDenied
            ? '此帳號尚未加入授權白名單'
            : userEmail
              ? hasAnyCards
                ? activeLanguage === 'ja'
                  ? '目前還沒有日文教材'
                  : '目前還沒有英文教材'
                : '你的字卡庫目前是空的'
              : '歡迎使用 Domain Lingo'}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">
          {accessDenied
            ? '本系統採 Zero-Trust 白名單存取控制，僅授權帳號可存取後端與個人資料庫。請切換授權帳號登入。'
            : userEmail
              ? activeLanguage === 'ja'
                ? '貼上日文 YouTube 訪談或教學影片連結與逐字稿，AI 會自動萃取道地日文表達、平假名讀音與語氣說明！'
                : '每位使用者的卡片、熟練度與單字本皆完全獨立。貼上 YouTube 影片連結與逐字稿即可自動生成領域字卡，或綁定你自己的試算表！'
              : '使用授權的 Google 帳號登入，即可建立完全獨立的個人字卡庫與雲端複習進度，與他人資料完全隔離。'}
        </p>

        <div className="mt-5">
          {accessDenied ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-800 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-zinc-700 active:scale-[0.98]"
            >
              <LogOut className="h-4 w-4" />
              切換其他 Google 帳號
            </button>
          ) : userEmail ? (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              {hasAnyCards && activeLanguage === 'ja'
                ? '貼上日文 YouTube 連結開始'
                : '貼上 YouTube 連結開始'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              使用 Google 帳號登入
            </button>
          )}
        </div>
      </section>
    );
  }

  const allCount = dueCount > 0 ? dueCount : totalActiveCount;

  return (
    <section className="rounded-[28px] bg-zinc-900 p-6 text-white shadow-[0_18px_40px_-18px_rgba(24,24,27,0.55)] dark:border dark:border-zinc-800">
      {(activeSource !== 'ALL' || activeTopic !== 'ALL') && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
          <span className="truncate">
            🎯 目前篩選：{activeSource !== 'ALL' ? activeSource : activeTopic}
          </span>
          <button
            type="button"
            onClick={onClearFilter}
            className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/35"
          >
            清除
          </button>
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            依熟練權重與趨勢・自動派發題型
          </p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight">
            {dueCount}
            <span className="ml-1.5 text-sm font-medium text-zinc-400">
              張待複習
            </span>
          </p>
        </div>
        <div className="rounded-full bg-zinc-800 p-1">
          <ModeToggle mode={displayMode} onChange={onToggleDisplayMode} />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-zinc-800/80 px-3 py-2">
        <span className="text-[11px] font-medium text-zinc-300">每輪上限</span>
        <div className="flex items-center gap-1" role="group" aria-label="每輪題數上限">
          {[
            { value: 10, label: '10 張' },
            { value: 20, label: '20 張' },
            { value: 30, label: '30 張' },
            { value: 0, label: `全部 (${allCount})` },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={sessionLimit === opt.value}
              onClick={() => onChangeSessionLimit(opt.value)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                sessionLimit === opt.value
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onStartStudy(true, 'auto')}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
        >
          <Play className="h-4 w-4 fill-current" />
          智慧快刷
        </button>

        <button
          type="button"
          onClick={() => onStartStudy(true, 'quiz')}
          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-zinc-700 active:scale-[0.98]"
        >
          <ListChecks className="h-4 w-4 text-amber-400" />
          純四選一
        </button>
      </div>
    </section>
  );
}
