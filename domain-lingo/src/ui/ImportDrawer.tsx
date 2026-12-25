import { Check, Copy, ExternalLink, FileJson, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  AI_LAUNCHERS,
  type AiLauncherConfig,
  buildAiLauncherUrl,
  buildExternalAiPrompt,
  DEFAULT_PROMPT_TOPIC,
  PRESET_TOPICS,
  type PromptCardCount,
} from './promptTemplate';

const SAMPLE_JSON = JSON.stringify(
  [
    {
      id: 'demo-01',
      topic: 'Product Strategy',
      language: 'en',
      sourceTitle: 'Sample Deck',
      timestamp: '01:10',
      endTimestamp: '01:16',
      scenarioZh: '開會建議先聚焦在最核心的使用者痛點',
      clozeEn: 'We should ____ on our highest-retention workflow first.',
      answerPhrase: 'double down',
      fullSentenceEn:
        'We should double down on our highest-retention workflow first.',
      plainEn: 'focus much more effort on',
      nuanceZh: '口語與商業會議極高頻，表示「加碼投入已經證明有效的方向」。',
      cardType: 'frame',
    },
  ],
  null,
  2
);

export function ImportDrawer({
  open,
  existingTopics = [],
  onClose,
  onImport,
}: {
  open: boolean;
  existingTopics?: string[];
  onClose: () => void;
  onImport: (raw: string) => Promise<{ count: number; warnings: string[] }>;
}) {
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [promptCardCount, setPromptCardCount] = useState<PromptCardCount>('auto');
  const [promptTopic, setPromptTopic] = useState<string>(DEFAULT_PROMPT_TOPIC);
  const [customTopicOpen, setCustomTopicOpen] = useState(false);

  const [rawText, setRawText] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importedCount, setImportedCount] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, submitting]);

  if (!open) return null;

  const topicChoices = Array.from(
    new Set([
      ...PRESET_TOPICS,
      ...existingTopics.filter((t) => Boolean(t?.trim())),
    ])
  ).slice(0, 8);

  const handleClose = () => {
    setLocalError(null);
    setWarnings([]);
    setImportedCount(null);
    setCopiedPrompt(false);
    setLaunchNotice(null);
    onClose();
  };

  const handleCopyPrompt = async () => {
    const promptText = buildExternalAiPrompt(
      youtubeUrl,
      promptCardCount,
      promptTopic
    );
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(promptText);
      }
      setLaunchNotice(null);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2400);
    } catch {
      setLocalError('無法自動存取剪貼簿，請手動授權剪貼簿權限後重試。');
    }
  };

  const handleLaunchAi = (launcher: AiLauncherConfig) => {
    const promptText = buildExternalAiPrompt(
      youtubeUrl,
      promptCardCount,
      promptTopic
    );
    const { url, prefilled } = buildAiLauncherUrl(launcher, promptText);
    // Call window.open synchronously within the user gesture so iOS Safari does not block it.
    window.open(url, '_blank', 'noopener,noreferrer');
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(promptText).catch(() => {});
    }
    setLaunchNotice(
      prefilled
        ? `已開啟 ${launcher.label} 並預填 Prompt（同時已複製備援）`
        : `已複製 Prompt，到 ${launcher.label} 貼上即可`
    );
  };

  const handleJsonSubmit = async () => {
    setLocalError(null);
    setWarnings([]);
    setImportedCount(null);
    setSubmitting(true);
    try {
      const res = await onImport(rawText);
      setRawText('');
      if (res.warnings.length > 0) {
        setWarnings(res.warnings);
        setImportedCount(res.count);
      } else {
        handleClose();
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : '匯入失敗，請檢查格式。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-drawer-title"
      data-testid="import-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          handleClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/45 p-0 sm:items-center sm:p-4 dark:bg-black/70"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] safe-bottom dark:border dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <FileJson className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
            <h2
              id="import-drawer-title"
              className="text-base font-bold text-zinc-900 dark:text-zinc-100"
            >
              新增學習教材
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="關閉"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Step 1: Copy Prompt or 1-Click Open External AI */}
          <div className="space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/70 dark:bg-emerald-950/35">
            <span className="block text-xs font-bold text-emerald-950 dark:text-emerald-200">
              ① 產生並帶入 AI Prompt
            </span>

            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="選填：貼上 YouTube 連結（自動帶入原片網址）"
              className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-900 dark:border-emerald-800/70 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-emerald-400"
            />

            {/* Unified Topic Tag Picker */}
            <div>
              <p className="mb-1 text-[10px] font-semibold text-emerald-900/80 dark:text-emerald-300/90">
                主題標籤
              </p>
              <div
                role="group"
                aria-label="選擇統一主題標籤"
                className="flex flex-wrap gap-1.5"
              >
                {topicChoices.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    aria-pressed={promptTopic === topic}
                    onClick={() => {
                      setPromptTopic(topic);
                      setCustomTopicOpen(false);
                    }}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      promptTopic === topic
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border border-emerald-200 bg-white text-emerald-950 hover:bg-emerald-100/60 dark:border-emerald-800/70 dark:bg-zinc-900 dark:text-emerald-200 dark:hover:bg-emerald-950/60'
                    }`}
                  >
                    {topic}
                  </button>
                ))}
                <button
                  type="button"
                  aria-expanded={customTopicOpen}
                  onClick={() => setCustomTopicOpen((v) => !v)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    customTopicOpen
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border border-dashed border-emerald-300 bg-white/70 text-emerald-900 hover:bg-emerald-100/60 dark:border-emerald-700 dark:bg-zinc-900/60 dark:text-emerald-300'
                  }`}
                >
                  + 自訂
                </button>
              </div>
              {customTopicOpen && (
                <input
                  type="text"
                  aria-label="自訂統一主題標籤"
                  value={promptTopic}
                  onChange={(e) => setPromptTopic(e.target.value)}
                  placeholder="輸入自訂標籤（例：AI Engineering）"
                  className="mt-1.5 w-full rounded-xl border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-900 outline-none focus:border-zinc-900 dark:border-emerald-800/70 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-emerald-400"
                />
              )}
            </div>

            {/* Prompt Card Count Picker (AI Auto vs Explicit Count) */}
            <div>
              <p className="mb-1 text-[10px] font-semibold text-emerald-900/80 dark:text-emerald-300/90">
                產出卡片張數
              </p>
              <div
                role="group"
                aria-label="選擇 Prompt 卡片張數"
                className="flex flex-wrap gap-1.5"
              >
                {(
                  [
                    { value: 'auto', label: 'AI 決定' },
                    { value: 10, label: '10 張' },
                    { value: 15, label: '15 張' },
                    { value: 20, label: '20 張' },
                    { value: 30, label: '30 張' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    aria-pressed={promptCardCount === opt.value}
                    onClick={() => setPromptCardCount(opt.value)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      promptCardCount === opt.value
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border border-emerald-200 bg-white text-emerald-950 hover:bg-emerald-100/60 dark:border-emerald-800/70 dark:bg-zinc-900 dark:text-emerald-200 dark:hover:bg-emerald-950/60'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Copy + 1-Click AI Launchers */}
            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.99]"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    已複製 Prompt
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    複製 Prompt
                  </>
                )}
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                {AI_LAUNCHERS.map((launcher) => (
                  <button
                    key={launcher.id}
                    type="button"
                    onClick={() => handleLaunchAi(launcher)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200/90 bg-white px-2 py-2 text-[11px] font-semibold text-emerald-950 transition hover:bg-emerald-100/60 active:scale-[0.98] dark:border-emerald-800/70 dark:bg-zinc-900 dark:text-emerald-200 dark:hover:bg-emerald-950/70"
                  >
                    <span>{launcher.label}</span>
                    <ExternalLink className="h-3 w-3 opacity-65" />
                  </button>
                ))}
              </div>

              {launchNotice && (
                <p
                  role="status"
                  className="text-center text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
                >
                  {launchNotice}
                </p>
              )}
            </div>
          </div>

          {/* Step 2: Paste JSON & Import */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="json-import-textarea"
                className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
              >
                ② 貼上 AI 回傳的 JSON
              </label>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_JSON)}
                className="text-[11px] font-semibold text-[#2B4C7E] hover:underline dark:text-sky-400"
              >
                填入範例格式
              </button>
            </div>

            <textarea
              id="json-import-textarea"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={6}
              placeholder='貼上 JSON 陣列或 { "cards": [...] }...'
              className="w-full rounded-2xl border border-stone-200 bg-stone-50 p-3 font-mono text-xs text-zinc-800 outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400 dark:focus:bg-zinc-900"
            />
          </div>

          {localError && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-200"
            >
              {localError}
            </div>
          )}

          {importedCount !== null && (
            <div
              role="status"
              className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-200"
            >
              已成功匯入 {importedCount} 張卡片（請留意以下提示）：
            </div>
          )}

          {warnings.length > 0 && (
            <div
              role="note"
              className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              {warnings.join(' ')}
            </div>
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 rounded-2xl border border-stone-200 bg-stone-50 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              {importedCount !== null ? '完成關閉' : '取消'}
            </button>
            <button
              type="button"
              disabled={submitting || !rawText.trim()}
              onClick={() => void handleJsonSubmit()}
              className="flex-1 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-45 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {submitting ? '匯入中...' : '確認匯入'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
