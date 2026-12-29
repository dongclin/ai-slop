import { Link2, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AutomationCardCount } from '../domain/types';
import { PRESET_TOPICS } from './promptTemplate';

const AUTOMATION_CARD_COUNT_OPTIONS: readonly {
  value: AutomationCardCount;
  label: string;
}[] = [
  { value: 'auto', label: 'AI 決定' },
  { value: 10, label: '10 張' },
  { value: 15, label: '15 張' },
  { value: 20, label: '20 張' },
  { value: 30, label: '30 張' },
];

export function AutomationSettingsDrawer({
  open,
  topic,
  brief,
  cardCount = 'auto',
  existingTopics = [],
  errorMessage = null,
  onClose,
  onSave,
  onEnqueueUrl,
}: {
  open: boolean;
  topic: string;
  brief: string;
  cardCount?: AutomationCardCount;
  existingTopics?: string[];
  errorMessage?: string | null;
  onClose: () => void;
  onSave: (
    topic: string,
    brief: string,
    cardCount: AutomationCardCount
  ) => Promise<boolean>;
  onEnqueueUrl?: (url: string, topic: string) => Promise<boolean>;
}) {
  const [draftTopic, setDraftTopic] = useState(topic);
  const [draftBrief, setDraftBrief] = useState(brief);
  const [draftCardCount, setDraftCardCount] = useState<AutomationCardCount>(cardCount);
  const [draftUrl, setDraftUrl] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [enqueueing, setEnqueueing] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const busyRef = useRef(false);
  const onCloseRef = useRef(onClose);

  busyRef.current = saving || enqueueing;
  onCloseRef.current = onClose;

  // Reset drafts ONLY on closed -> open transition so background refreshes never wipe active user input
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraftTopic(topic);
      setDraftBrief(brief);
      setDraftCardCount(cardCount);
      setDraftUrl('');
      setInlineError(null);
    }
    wasOpenRef.current = open;
  }, [open, topic, brief, cardCount]);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) {
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === sheetRef.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const topicChoices = Array.from(
    new Set([
      ...PRESET_TOPICS,
      ...existingTopics.filter((t) => Boolean(t?.trim())),
    ])
  ).slice(0, 8);

  const handleSubmit = async () => {
    setInlineError(null);
    setSaving(true);
    try {
      const ok = await onSave(draftTopic, draftBrief, draftCardCount);
      if (ok) {
        onClose();
      } else {
        setInlineError('儲存設定失敗，請稍後再試。');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEnqueue = async () => {
    if (!onEnqueueUrl || !draftUrl.trim()) return;
    setInlineError(null);
    setEnqueueing(true);
    try {
      const ok = await onEnqueueUrl(draftUrl.trim(), draftTopic.trim() || 'AI Engineering');
      if (ok) {
        setDraftUrl('');
        onClose();
      } else {
        setInlineError('請貼上有效的 YouTube 影片連結（youtube.com 或 youtu.be）。');
      }
    } finally {
      setEnqueueing(false);
    }
  };

  const visibleError = errorMessage || inlineError;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="automation-settings-title"
      data-testid="automation-settings-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !enqueueing) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/45 p-0 sm:items-center sm:p-4 dark:bg-black/70"
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl outline-none sm:rounded-[28px] safe-bottom dark:border dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center justify-between pb-3">
          <h2
            id="automation-settings-title"
            className="inline-flex items-center gap-1.5 text-base font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            <SlidersHorizontal className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            每日推薦與背景佇列
          </h2>
          <button
            type="button"
            disabled={saving || enqueueing}
            onClick={onClose}
            aria-label="關閉設定"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition hover:bg-stone-200 disabled:opacity-45 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {visibleError && (
          <div
            role="alert"
            className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200"
          >
            {visibleError}
          </div>
        )}

        {onEnqueueUrl && (
          <div className="mb-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/45 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <label
              htmlFor="automation-queue-url"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-950 dark:text-emerald-200"
            >
              <Link2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              貼上 YouTube 連結（排入背景產卡）
            </label>
            <div className="flex gap-2">
              <input
                id="automation-queue-url"
                type="url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !enqueueing && draftUrl.trim()) {
                    e.preventDefault();
                    void handleEnqueue();
                  }
                }}
                placeholder="https://youtu.be/... 或 youtube.com/watch?v=..."
                className="min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white dark:border-emerald-800/70 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-emerald-400 dark:focus:bg-zinc-900"
              />
              <button
                type="button"
                disabled={enqueueing || !draftUrl.trim()}
                onClick={() => void handleEnqueue()}
                className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-45"
              >
                {enqueueing ? '送出中…' : '排入背景產卡'}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-900/75 dark:text-emerald-300/80">
              送出後會先顯示在首頁待處理區，交由你的 Agent 在背景產卡並送進今日推薦。
            </p>
          </div>
        )}

        <p className="text-xs leading-relaxed text-stone-500 dark:text-zinc-400">
          每日自動化排程會優先處理待處理連結，沒連結時則依下方主題與描述挑高觀看影片送到「今日推薦」。
        </p>

        <div className="mt-3.5 space-y-3.5">
          <div>
            <label
              htmlFor="automation-topic-input"
              className="mb-1.5 block text-xs font-bold text-zinc-800 dark:text-zinc-200"
            >
              推薦主題標籤
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {topicChoices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => setDraftTopic(choice)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    draftTopic === choice
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  {choice}
                </button>
              ))}
            </div>
            <input
              id="automation-topic-input"
              type="text"
              maxLength={60}
              value={draftTopic}
              onChange={(e) => setDraftTopic(e.target.value)}
              placeholder="例：AI Engineering"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400 dark:focus:bg-zinc-900"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                每次產出卡片張數
              </span>
              <span className="text-[10px] text-stone-400 dark:text-zinc-500">
                佇列與每日推薦共用
              </span>
            </div>
            <div
              role="group"
              aria-label="選擇自動化產卡張數"
              className="flex flex-wrap gap-1.5"
            >
              {AUTOMATION_CARD_COUNT_OPTIONS.map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  aria-pressed={draftCardCount === opt.value}
                  onClick={() => setDraftCardCount(opt.value)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    draftCardCount === opt.value
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="automation-brief-input"
                className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
              >
                偏好條件描述（選填）
              </label>
              <span className="text-[10px] text-stone-400 dark:text-zinc-500">
                {draftBrief.length}/240
              </span>
            </div>
            <textarea
              id="automation-brief-input"
              rows={3}
              maxLength={240}
              value={draftBrief}
              onChange={(e) => setDraftBrief(e.target.value)}
              placeholder="例：優先找觀看次數高、口語自然的 AI Agent 與系統架構英文影片"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm leading-relaxed text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400 dark:focus:bg-zinc-900"
            />
          </div>
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            disabled={saving || enqueueing}
            onClick={onClose}
            className="flex-1 rounded-2xl border border-stone-200 bg-stone-50 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            取消
          </button>
          <button
            type="button"
            disabled={saving || enqueueing || !draftTopic.trim()}
            onClick={() => void handleSubmit()}
            className="flex-1 rounded-2xl bg-zinc-900 py-3 text-sm font-bold text-white transition hover:bg-zinc-800 disabled:opacity-45 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {saving ? '儲存中...' : '儲存設定'}
          </button>
        </div>
      </div>
    </div>
  );
}
