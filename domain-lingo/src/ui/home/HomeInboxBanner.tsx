import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AutomationQueueItem,
  InboxSourceGroup,
} from '../../domain/types';

export function HomeInboxBanner({
  inboxSources,
  queueItems = [],
  onAccept,
  onDismiss,
  onCancelQueue,
  onRefreshQueue,
  onOpenSettings,
}: {
  inboxSources: InboxSourceGroup[];
  queueItems?: AutomationQueueItem[];
  onAccept: (sourceTitle: string) => Promise<void> | void;
  onDismiss: (sourceTitle: string) => Promise<void> | void;
  onCancelQueue?: (id: string) => Promise<void> | void;
  onRefreshQueue?: () => Promise<void> | void;
  onOpenSettings?: () => void;
}) {
  const [expandedTitle, setExpandedTitle] = useState<string | null>(null);
  const [busyTitle, setBusyTitle] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  if (inboxSources.length === 0 && queueItems.length === 0) return null;

  const runAction = async (
    title: string,
    fn: (sourceTitle: string) => Promise<void> | void
  ) => {
    if (busyTitle) return;
    setBusyTitle(title);
    try {
      await fn(title);
      if (expandedTitle === title) setExpandedTitle(null);
    } finally {
      setBusyTitle(null);
    }
  };

  const handleRefresh = async () => {
    if (!onRefreshQueue || refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshQueue();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section
      aria-label="每日自動推薦收件匣"
      className="mb-3 space-y-2.5 rounded-[24px] border border-emerald-200/80 bg-white p-4 shadow-2xs dark:border-emerald-900/60 dark:bg-zinc-900"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          <Sparkles className="h-3.5 w-3.5" />
          {inboxSources.length > 0 && queueItems.length > 0
            ? `今日推薦（${inboxSources.length}）· ${queueItems.length} 待處理`
            : inboxSources.length > 0
              ? `今日推薦（${inboxSources.length}）`
              : `背景待處理（${queueItems.length}）`}
        </span>
        <div className="flex items-center gap-1">
          {queueItems.length > 0 && onRefreshQueue && (
            <button
              type="button"
              onClick={() => void handleRefresh()}
              aria-label="重新整理狀態"
              title="重新檢查背景進度"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="每日推薦設定"
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-stone-500 transition hover:bg-stone-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <SlidersHorizontal className="h-3 w-3" />
              設定
            </button>
          )}
        </div>
      </div>

      {queueItems.length > 0 && (
        <div className="space-y-2">
          {queueItems.map((item) => {
            const isProcessing = item.status === 'processing';
            const isFailed = item.status === 'failed';
            const shortUrl = item.url.replace(/^https?:\/\//, '');
            return (
              <div
                key={item.id}
                className={`rounded-2xl border px-3 py-2.5 transition ${
                  isFailed
                    ? 'border-red-200/80 bg-red-50/70 dark:border-red-900/50 dark:bg-red-950/35'
                    : isProcessing
                      ? 'border-emerald-200/80 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/30'
                      : 'border-stone-200/80 bg-[#FAF9F5] dark:border-zinc-800 dark:bg-zinc-950/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                      {isProcessing ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Processing…
                        </span>
                      ) : isFailed ? (
                        <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300">
                          <AlertCircle className="h-3 w-3" />
                          Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                          <Clock className="h-3 w-3" />
                          Pending
                        </span>
                      )}
                      <span className="text-stone-400 dark:text-zinc-500">·</span>
                      <span className="truncate text-stone-500 dark:text-zinc-400">
                        {item.topic}
                      </span>
                    </div>

                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={item.title || shortUrl}
                      className="mt-0.5 block truncate text-xs font-medium text-zinc-800 underline decoration-stone-300 underline-offset-2 hover:text-zinc-950 dark:text-zinc-200 dark:decoration-zinc-700 dark:hover:text-zinc-100"
                    >
                      {item.title || shortUrl}
                    </a>

                    {isFailed && item.errorMessage && (
                      <p className="mt-1 text-[11px] text-red-700/90 dark:text-red-300/90">
                        {item.errorMessage}
                      </p>
                    )}

                    {isProcessing && (
                      <div
                        aria-hidden="true"
                        className="mt-2 h-1 w-full overflow-hidden rounded-full bg-emerald-200/70 dark:bg-emerald-950"
                      >
                        <div className="h-full w-2/3 animate-pulse rounded-full bg-emerald-500 dark:bg-emerald-400" />
                      </div>
                    )}
                  </div>

                  {onCancelQueue && (
                    <button
                      type="button"
                      aria-label={`取消排隊 ${item.url}`}
                      title="移除此項目"
                      onClick={() => void onCancelQueue(item.id)}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-200/70 hover:text-zinc-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {inboxSources.length > 0 && (
        <div className="space-y-2.5">
          {inboxSources.map((group) => {
            const isExpanded = expandedTitle === group.title;
            const anyBusy = Boolean(busyTitle);
            const latestDate = group.cards.reduce((max, c) => {
              const d = (c.createdAt ?? '').trim().slice(0, 10);
              return d > max ? d : max;
            }, '');
            return (
              <div
                key={group.title}
                className="rounded-2xl border border-stone-200/80 bg-[#FAF9F5] p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                      {group.topic} · {group.cards.length} 張
                      {latestDate ? ` · ${latestDate}` : ''}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {group.title}
                    </p>
                  </div>
                  {group.sourceUrl.startsWith('https://') && (
                    <a
                      href={group.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="開啟原影片"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-200/70 hover:text-zinc-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {isExpanded && (
                  <ul className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto border-t border-stone-200/70 pt-2.5 dark:border-zinc-800">
                    {group.cards.map((card) => (
                      <li
                        key={card.id}
                        className="rounded-xl bg-white px-2.5 py-2 text-xs dark:bg-zinc-900"
                      >
                        <p className="font-bold text-zinc-900 dark:text-zinc-100">
                          {card.answerPhrase}
                        </p>
                        <p className="mt-0.5 text-[11px] text-stone-500 dark:text-zinc-400">
                          {card.scenarioZh}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void runAction(group.title, onAccept)}
                    className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
                  >
                    收進詞庫
                  </button>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedTitle((prev) =>
                        prev === group.title ? null : group.title
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <span>{isExpanded ? '收合' : '預覽'}</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void runAction(group.title, onDismiss)}
                    className="rounded-xl px-2.5 py-2 text-xs font-medium text-stone-500 transition hover:bg-stone-200/70 hover:text-zinc-800 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    略過
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
