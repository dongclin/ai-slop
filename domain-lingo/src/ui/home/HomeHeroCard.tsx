import { ExternalLink, ListChecks, LogOut, Play, Plus } from 'lucide-react';
import type { DisplayMode, StudyMode } from '../../domain/types';
import { ModeToggle } from '../ModeToggle';

const DEFAULT_LOCAL_PLAYER_URL = 'https://dongclin.github.io/ai-slop/domain-lingo/';

function resolveLocalPlayerUrl(): string | null {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  const configured = String(env.VITE_LOCAL_PLAYER_URL ?? '').trim();
  if (!configured) return DEFAULT_LOCAL_PLAYER_URL;
  if (configured.toLowerCase() === 'none') return null;
  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function HomeHeroCard({
  userEmail,
  isHydrating = false,
  accessDenied,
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
  const localPlayerUrl = resolveLocalPlayerUrl();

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
            ? '個人專屬空間'
            : userEmail
              ? '個人詞庫已就緒'
              : '個人專屬空間'}
        </p>
        <h2 className="mt-1.5 text-xl font-extrabold tracking-tight">
          {accessDenied
            ? '此帳號無存取權限'
            : userEmail
              ? '你的字卡庫目前是空的'
              : '歡迎使用 Domain Lingo'}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">
          {accessDenied
            ? '此站點僅供站主使用；想免費試用請直接開啟免登入 Local Player。'
            : userEmail
              ? '複製 AI Prompt 交給 Gemini / ChatGPT 生成領域字卡，貼回 JSON 就能立即開始刷卡練習！'
              : '請使用站主 Google 帳號登入以同步雲端字卡庫與複習進度。'}
        </p>

        <div className="mt-5 space-y-2.5">
          {accessDenied ? (
            <>
              {localPlayerUrl && (
                <a
                  href={localPlayerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
                >
                  <ExternalLink className="h-4 w-4" />
                  免登入體驗 Local Player
                </a>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-zinc-700 active:scale-[0.98]"
              >
                <LogOut className="h-4 w-4" />
                切換 Google 帳號
              </button>
            </>
          ) : userEmail ? (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              新增教材
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
              >
                使用 Google 帳號登入
              </button>
              {localPlayerUrl && (
                <a
                  href={localPlayerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-zinc-800/80 px-4 py-2.5 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  免登入體驗 Local Player
                </a>
              )}
            </>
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
            篩選：{activeSource !== 'ALL' ? activeSource : activeTopic}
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

      <div className="flex items-center justify-between gap-2">
        <p className="text-3xl font-extrabold tracking-tight">
          {dueCount}
          <span className="ml-1.5 text-sm font-medium text-zinc-400">
            張待複習
          </span>
        </p>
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
