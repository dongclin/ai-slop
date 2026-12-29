import {
  Archive,
  ArchiveRestore,
  BookOpen,
  ChevronDown,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type {
  ArchivedSourceItem,
  CardOrigin,
  SourceMetadata,
} from '../../domain/types';

const ORIGIN_LABEL: Record<CardOrigin, string> = {
  automation: '自動推薦',
  json_import: '手動匯入',
  sheets: '試算表',
  seed: '內建範例',
};

function formatSourceSubtitle(meta?: SourceMetadata): string | null {
  if (!meta) return null;
  const parts: string[] = [];
  if (meta.topic) parts.push(meta.topic);
  parts.push(ORIGIN_LABEL[meta.origin] ?? '手動匯入');
  if (meta.createdAt) parts.push(meta.createdAt);
  return parts.join(' · ');
}

export function SourceListSection({
  sourceTitles,
  sourceMetadata,
  archivedSources,
  activeSource,
  onSelectSource,
  onArchiveSource,
  onDeleteSource,
  onRenameSource,
}: {
  sourceTitles: string[];
  sourceMetadata?: Map<string, SourceMetadata>;
  archivedSources: ArchivedSourceItem[];
  activeSource: string;
  onSelectSource: (source: string) => void;
  onArchiveSource?: (sourceTitle: string, archived: boolean) => void;
  onDeleteSource?: (sourceTitle: string) => void;
  onRenameSource?: (oldTitle: string, newTitle: string) => Promise<boolean>;
}) {
  const [confirmDeleteTitle, setConfirmDeleteTitle] = useState<string | null>(null);
  const [renamingTitle, setRenamingTitle] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const handleRenameSave = async (oldTitle: string) => {
    if (!onRenameSource) return;
    setSavingRename(true);
    try {
      const ok = await onRenameSource(oldTitle, renameInput);
      if (ok) {
        setRenamingTitle(null);
        setRenameInput('');
      }
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <>
      {sourceTitles.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2.5 text-xs font-bold tracking-wider text-stone-500 uppercase dark:text-zinc-400">
            教材來源
          </h2>
          <div className="space-y-2">
            {sourceTitles.map((title) => {
              const selected = activeSource === title;
              const meta = sourceMetadata?.get(title);
              const subtitle = formatSourceSubtitle(meta);
              const isConfirmingDelete = confirmDeleteTitle === title;
              const isRenaming = renamingTitle === title;
              return (
                <div
                  key={title}
                  className={`overflow-hidden rounded-2xl border transition ${
                    selected
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border-stone-200/90 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectSource(selected ? 'ALL' : title)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-medium"
                    >
                      <BookOpen className="h-4 w-4 shrink-0 opacity-70" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{title}</span>
                        {subtitle && (
                          <span className="mt-0.5 block truncate text-[10px] font-normal opacity-60">
                            {subtitle}
                          </span>
                        )}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <span className="mr-1 text-[11px] opacity-65">
                        {selected ? '已篩選' : meta ? `${meta.count}張` : '單獨刷'}
                      </span>
                      {onRenameSource && (
                        <button
                          type="button"
                          aria-label={`重新命名教材 ${title}`}
                          title="修改教材名稱"
                          onClick={() => {
                            setConfirmDeleteTitle(null);
                            if (isRenaming) {
                              setRenamingTitle(null);
                            } else {
                              setRenamingTitle(title);
                              setRenameInput(title);
                            }
                          }}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition ${
                            selected
                              ? 'text-zinc-300 hover:bg-zinc-800 hover:text-white dark:text-zinc-600 dark:hover:bg-zinc-200 dark:hover:text-zinc-950'
                              : 'text-stone-400 hover:bg-stone-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
                          }`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onArchiveSource && (
                        <button
                          type="button"
                          aria-label={`封存教材 ${title}`}
                          title="封存教材（保留單字卡與紀錄）"
                          onClick={() => {
                            setConfirmDeleteTitle(null);
                            setRenamingTitle(null);
                            onArchiveSource(title, true);
                          }}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition ${
                            selected
                              ? 'text-zinc-300 hover:bg-zinc-800 hover:text-white dark:text-zinc-600 dark:hover:bg-zinc-200 dark:hover:text-zinc-950'
                              : 'text-stone-400 hover:bg-stone-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
                          }`}
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onDeleteSource && (
                        <button
                          type="button"
                          aria-label={`刪除教材 ${title}`}
                          title="刪除教材與所有單字卡"
                          onClick={() => {
                            setRenamingTitle(null);
                            setConfirmDeleteTitle(isConfirmingDelete ? null : title);
                          }}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition ${
                            selected
                              ? 'text-zinc-300 hover:bg-red-500/20 hover:text-red-300 dark:text-zinc-600 dark:hover:bg-red-100 dark:hover:text-red-600'
                              : 'text-stone-400 hover:bg-red-50 hover:text-red-600 dark:text-zinc-500 dark:hover:bg-red-950/60 dark:hover:text-red-400'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <SourceMasteryLine
                    title={title}
                    percent={meta?.masteryPercent ?? 0}
                    selected={selected}
                  />

                  {isRenaming && onRenameSource && (
                    <div className="flex items-center gap-2 rounded-b-2xl border-t border-stone-200/80 bg-stone-50 px-3.5 py-2.5 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-100">
                      <input
                        type="text"
                        aria-label="新的教材名稱"
                        value={renameInput}
                        onChange={(e) => setRenameInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !savingRename) {
                            void handleRenameSave(title);
                          } else if (e.key === 'Escape') {
                            setRenamingTitle(null);
                          }
                        }}
                        className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-400"
                      />
                      <button
                        type="button"
                        onClick={() => setRenamingTitle(null)}
                        className="shrink-0 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={savingRename || !renameInput.trim() || renameInput.trim() === title}
                        onClick={() => void handleRenameSave(title)}
                        className="shrink-0 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-45 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        {savingRename ? '儲存中' : '儲存'}
                      </button>
                    </div>
                  )}

                  {isConfirmingDelete && onDeleteSource && (
                    <DeleteConfirmBar
                      message="確定刪除教材與底下所有單字卡？（無法復原）"
                      onCancel={() => setConfirmDeleteTitle(null)}
                      onConfirm={() => {
                        setConfirmDeleteTitle(null);
                        onDeleteSource(title);
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {archivedSources.length > 0 && (
        <section className="mt-4">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="flex w-full items-center justify-between rounded-2xl border border-stone-200/80 bg-stone-50/90 px-4 py-2.5 text-xs font-semibold text-stone-600 hover:bg-stone-100 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <span className="inline-flex items-center gap-1.5">
              <Archive className="h-3.5 w-3.5 text-stone-400 dark:text-zinc-500" />
              已封存教材（{archivedSources.length}）
            </span>
            <ChevronDown
              className={`h-4 w-4 text-stone-400 transition dark:text-zinc-500 ${showArchived ? 'rotate-180' : ''}`}
            />
          </button>

          {showArchived && (
            <div className="mt-2 space-y-2">
              {archivedSources.map((src) => {
                const isConfirmingDelete = confirmDeleteTitle === src.title;
                const subtitle = formatSourceSubtitle(src);
                return (
                  <div
                    key={src.title}
                    className="overflow-hidden rounded-2xl border border-stone-200/80 bg-stone-50/70 text-stone-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400"
                  >
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate font-medium">{src.title}</span>
                          <span className="shrink-0 text-[10px] text-stone-400 dark:text-zinc-500">
                            {src.count}張
                          </span>
                        </span>
                        {subtitle && (
                          <span className="mt-0.5 block truncate text-[10px] text-stone-400 dark:text-zinc-500">
                            {subtitle}
                          </span>
                        )}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {onArchiveSource && (
                          <button
                            type="button"
                            aria-label={`還原教材 ${src.title}`}
                            title="解除封存"
                            onClick={() => onArchiveSource(src.title, false)}
                            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                          >
                            <ArchiveRestore className="h-3 w-3" />
                            還原
                          </button>
                        )}
                        {onDeleteSource && (
                          <button
                            type="button"
                            aria-label={`刪除已封存教材 ${src.title}`}
                            title="永久刪除"
                            onClick={() =>
                              setConfirmDeleteTitle(isConfirmingDelete ? null : src.title)
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-400 hover:bg-red-50 hover:text-red-600 dark:text-zinc-500 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <SourceMasteryLine
                      title={src.title}
                      percent={src.masteryPercent ?? 0}
                      selected={false}
                      muted
                    />

                    {isConfirmingDelete && onDeleteSource && (
                      <DeleteConfirmBar
                        message="確定永久刪除教材與所有單字卡？"
                        onCancel={() => setConfirmDeleteTitle(null)}
                        onConfirm={() => {
                          setConfirmDeleteTitle(null);
                          onDeleteSource(src.title);
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </>
  );
}

function SourceMasteryLine({
  title,
  percent,
  selected,
  muted = false,
}: {
  title: string;
  percent: number;
  selected: boolean;
  muted?: boolean;
}) {
  const clamped = Math.min(Math.max(Math.round(percent), 0), 100);
  const fillTone =
    clamped >= 35
      ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
      : 'bg-gradient-to-r from-amber-500 to-amber-400';

  return (
    <div
      role="progressbar"
      aria-label={`${title} 總熟悉度 ${clamped}%`}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      title={`總熟悉度 ${clamped}%`}
      className={`h-[3px] w-full ${
        selected
          ? 'bg-white/15 dark:bg-zinc-950/15'
          : 'bg-stone-100 dark:bg-zinc-800/80'
      }`}
    >
      <div
        style={{ width: `${clamped}%` }}
        className={`h-full transition-all duration-300 ${fillTone} ${
          muted ? 'opacity-65' : ''
        }`}
      />
    </div>
  );
}

function DeleteConfirmBar({
  message,
  onCancel,
  onConfirm,
}: {
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-b-2xl border-t border-red-200/70 bg-red-50 px-3.5 py-2 text-[11px] text-red-900 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
      <span>{message}</span>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 font-semibold text-stone-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          取消
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-lg bg-red-600 px-2.5 py-1 font-bold text-white hover:bg-red-700"
        >
          確定刪除
        </button>
      </div>
    </div>
  );
}
