import { Download, ExternalLink, Link2, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { IngestQuotaStatus } from '../../domain/types';

export function CardBankSection({
  spreadsheetId,
  spreadsheetUrl,
  lastSyncedAt,
  syncing,
  quota,
  onSaveSpreadsheetId,
  onSyncSheets,
  onExportBackup,
  onOpenImport,
}: {
  spreadsheetId: string;
  spreadsheetUrl: string | null;
  lastSyncedAt: number | null;
  syncing: boolean;
  quota: IngestQuotaStatus | null;
  onSaveSpreadsheetId?: (rawUrlOrId: string) => Promise<boolean>;
  onSyncSheets?: () => void;
  onExportBackup?: () => void;
  onOpenImport: () => void;
}) {
  const [sheetEditorOpen, setSheetEditorOpen] = useState(false);
  const [sheetInput, setSheetInput] = useState(spreadsheetId);
  const [savingSheet, setSavingSheet] = useState(false);

  const handleSheetSave = async () => {
    if (!onSaveSpreadsheetId) return;
    setSavingSheet(true);
    try {
      const ok = await onSaveSpreadsheetId(sheetInput);
      if (ok) setSheetEditorOpen(false);
    } finally {
      setSavingSheet(false);
    }
  };

  return (
    <section className="mt-6 rounded-3xl border border-stone-200/90 bg-white p-4 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold tracking-wider text-stone-500 uppercase dark:text-zinc-400">
          詞庫管理
        </h2>
        <div className="flex items-center gap-2.5">
          {onSaveSpreadsheetId && (
            <button
              type="button"
              onClick={() => {
                setSheetInput(spreadsheetId);
                setSheetEditorOpen((o) => !o);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <Link2 className="h-3 w-3" />
              設定試算表
            </button>
          )}
          {spreadsheetUrl && (
            <a
              href={spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B4C7E] hover:underline dark:text-sky-400"
            >
              開啟試算表
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {sheetEditorOpen && onSaveSpreadsheetId && (
        <div className="mb-3 rounded-2xl border border-stone-200 bg-stone-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
          <label
            htmlFor="personal-sheet-input"
            className="block text-[11px] font-semibold text-stone-600 dark:text-zinc-400"
          >
            貼上你自己的 Google 試算表網址或 ID（僅儲存在你的帳號中）
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="personal-sheet-input"
              type="text"
              value={sheetInput}
              onChange={(e) => setSheetInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-400"
            />
            <button
              type="button"
              disabled={savingSheet}
              onClick={() => void handleSheetSave()}
              className="shrink-0 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              {savingSheet ? '儲存中' : '儲存'}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {onSyncSheets ? (
          <button
            type="button"
            disabled={syncing}
            onClick={onSyncSheets}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-stone-50 px-3 py-3 text-xs font-semibold text-zinc-800 transition hover:bg-stone-100 active:scale-[0.98] disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? '同步中...' : '同步試算表'}
          </button>
        ) : onExportBackup ? (
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-stone-50 px-3 py-3 text-xs font-semibold text-zinc-800 transition hover:bg-stone-100 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            匯出 JSON 備份
          </button>
        ) : null}

        <button
          type="button"
          onClick={onOpenImport}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-stone-50 px-3 py-3 text-xs font-semibold text-zinc-800 transition hover:bg-stone-100 active:scale-[0.98] dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-100 dark:hover:bg-zinc-800 ${
            !onSyncSheets && !onExportBackup ? 'col-span-2' : ''
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          新增教材
        </button>
      </div>

      {quota && (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-[11px] font-medium text-stone-500 dark:bg-zinc-950/60 dark:text-zinc-400">
          <span>
            本週影片額度：剩餘{' '}
            <strong className="text-zinc-800 dark:text-zinc-100">
              {Math.max(quota.weeklyLimit - quota.weeklyUsed, 0)} / {quota.weeklyLimit}
            </strong>{' '}
            支
          </span>
          <span className="text-[10px] text-stone-400 dark:text-zinc-500">每週一重置</span>
        </div>
      )}

      {lastSyncedAt && (
        <p className="mt-2.5 text-center text-[11px] text-stone-400 dark:text-zinc-500">
          上次同步：{new Date(lastSyncedAt).toLocaleString('zh-TW')}
        </p>
      )}
    </section>
  );
}
