import {
  AlertTriangle,
  Check,
  Copy,
  FileJson,
  Info,
  Link2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  CardLanguage,
  IngestQuotaStatus,
  YouTubeIngestRequest,
  YouTubeIngestResponse,
} from '../domain/types';
import { ApiError } from '../services/apiClient';
import {
  buildExternalAiPrompt,
  getDefaultTopicForLanguage,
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
  quota = null,
  defaultLanguage = 'en',
  existingTopics = [],
  onClose,
  onImport,
  onIngestYouTube,
}: {
  open: boolean;
  quota?: IngestQuotaStatus | null;
  defaultLanguage?: CardLanguage;
  existingTopics?: string[];
  onClose: () => void;
  onImport: (raw: string) => Promise<{ count: number; warnings: string[] }>;
  onIngestYouTube?: (payload: YouTubeIngestRequest) => Promise<YouTubeIngestResponse>;
}) {
  const [tab, setTab] = useState<'youtube' | 'json'>(onIngestYouTube ? 'youtube' : 'json');
  const [language, setLanguage] = useState<CardLanguage>(defaultLanguage);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [transcriptText, setTranscriptText] = useState('');
  const [needManualTranscript, setNeedManualTranscript] = useState(false);
  const [allowDirectVideo, setAllowDirectVideo] = useState(false);
  const [showCostTooltip, setShowCostTooltip] = useState(false);
  const [cardCount, setCardCount] = useState(20);
  const [promptCardCount, setPromptCardCount] = useState<PromptCardCount>('auto');
  const [topicHint, setTopicHint] = useState('');
  const [promptTopic, setPromptTopic] = useState(() =>
    getDefaultTopicForLanguage(defaultLanguage)
  );
  const [customTopicOpen, setCustomTopicOpen] = useState(false);

  const [rawText, setRawText] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [spendCapHit, setSpendCapHit] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importedCount, setImportedCount] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setLanguage(defaultLanguage);
    setPromptTopic(getDefaultTopicForLanguage(defaultLanguage));
  }, [open, defaultLanguage]);

  const handleSelectLanguage = (nextLang: CardLanguage) => {
    setLanguage(nextLang);
    if (
      !promptTopic.trim() ||
      PRESET_TOPICS.en.includes(promptTopic) ||
      PRESET_TOPICS.ja.includes(promptTopic)
    ) {
      setPromptTopic(getDefaultTopicForLanguage(nextLang));
    }
  };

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
      ...PRESET_TOPICS[language],
      ...existingTopics.filter((t) => Boolean(t?.trim())),
    ])
  ).slice(0, 8);

  const weeklyRemaining = quota
    ? Math.max(quota.weeklyLimit - quota.weeklyUsed, 0)
    : null;
  const isQuotaBlocked = Boolean(
    quota?.monthlyBlocked || (weeklyRemaining !== null && weeklyRemaining <= 0)
  );

  const handleClose = () => {
    setLocalError(null);
    setSpendCapHit(false);
    setWarnings([]);
    setImportedCount(null);
    setNeedManualTranscript(false);
    setAllowDirectVideo(false);
    setShowCostTooltip(false);
    setCopiedPrompt(false);
    onClose();
  };

  const handleCopyPrompt = async () => {
    const promptText = buildExternalAiPrompt(
      language,
      youtubeUrl,
      promptCardCount,
      promptTopic
    );
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(promptText);
      }
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2400);
    } catch {
      setLocalError('無法自動存取剪貼簿，請手動授權剪貼簿權限後重試。');
    }
  };

  const handleYouTubeSubmit = async () => {
    if (!onIngestYouTube) return;
    setLocalError(null);
    setSpendCapHit(false);
    setWarnings([]);
    setImportedCount(null);
    setSubmitting(true);
    try {
      await onIngestYouTube({
        youtubeUrl: youtubeUrl.trim(),
        transcriptText: transcriptText.trim() || undefined,
        cardCount,
        topicHint: topicHint.trim() || undefined,
        language,
        allowDirectVideo,
      });
      setYoutubeUrl('');
      setTranscriptText('');
      setTopicHint('');
      setNeedManualTranscript(false);
      setAllowDirectVideo(false);
      handleClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TRANSCRIPT_UNAVAILABLE') {
        setNeedManualTranscript(true);
      }
      if (err instanceof ApiError && err.code === 'SPEND_CAP_BREACHED') {
        setSpendCapHit(true);
      }
      setLocalError(
        err instanceof Error ? err.message : '影片轉卡失敗，請確認連結後再試。'
      );
    } finally {
      setSubmitting(false);
    }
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
            {tab === 'youtube' ? (
              <Link2 className="h-5 w-5 text-red-600 dark:text-red-400" />
            ) : (
              <FileJson className="h-5 w-5 text-zinc-800 dark:text-zinc-200" />
            )}
            <h2 id="import-drawer-title" className="text-base font-bold text-zinc-900 dark:text-zinc-100">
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

        {/* Mode Tabs: YouTube URL (Primary) vs Advanced JSON */}
        {onIngestYouTube && (
          <div
            role="tablist"
            className="mb-4 grid grid-cols-2 rounded-2xl bg-stone-100 p-1 text-xs font-semibold dark:bg-zinc-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'youtube'}
              onClick={() => {
                setTab('youtube');
                setLocalError(null);
              }}
              className={`rounded-xl py-2 transition ${
                tab === 'youtube'
                  ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-stone-500 dark:text-zinc-400'
              }`}
            >
              🎬 YouTube 影片連結
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'json'}
              onClick={() => {
                setTab('json');
                setLocalError(null);
              }}
              className={`rounded-xl py-2 transition ${
                tab === 'json'
                  ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-stone-500 dark:text-zinc-400'
              }`}
            >
              進階：貼上 JSON
            </button>
          </div>
        )}

        {tab === 'youtube' && onIngestYouTube ? (
          <div className="space-y-3">
            {quota && (
              <div className="rounded-2xl bg-stone-50 px-3.5 py-2 text-[11px] font-medium text-stone-600 dark:bg-zinc-950/70 dark:text-zinc-300">
                <div className="flex items-center justify-between">
                  <span>本週剩餘額度：{weeklyRemaining} / {quota.weeklyLimit} 支</span>
                  <span>本月全站：{quota.monthlyVideos} / {quota.monthlyMaxVideos} 支</span>
                </div>
                <p className="mt-0.5 text-[10px] text-stone-400 dark:text-zinc-500">
                  個人額度每週一 00:00（台北時間）自動重置
                </p>
              </div>
            )}

            {quota?.monthlyBlocked && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
              >
                本月全站影片轉卡額度已達上限，已自動暫停送出新請求並通知管理員，將於下月 1 日自動恢復。
              </div>
            )}

            {!quota?.monthlyBlocked && weeklyRemaining !== null && weeklyRemaining <= 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
              >
                你本週已用完 {quota?.weeklyLimit ?? 35} 支影片轉卡額度，將於下週一 00:00 自動重置。
              </div>
            )}

            {/* Material Language Switcher */}
            <div>
              <span className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                教材語言
              </span>
              <div
                role="group"
                aria-label="選擇教材語言"
                className="grid grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  aria-pressed={language === 'en'}
                  onClick={() => setLanguage('en')}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    language === 'en'
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  🇺🇸 英文教材
                </button>
                <button
                  type="button"
                  aria-pressed={language === 'ja'}
                  onClick={() => setLanguage('ja')}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    language === 'ja'
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  🇯🇵 日文教材
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="yt-url-input"
                className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                貼上 YouTube 影片連結
              </label>
              <input
                id="yt-url-input"
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://youtu.be/... 或 https://www.youtube.com/watch?v=..."
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400 dark:focus:bg-zinc-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="yt-count-select"
                  className="mb-1 block text-[11px] font-semibold text-stone-600 dark:text-zinc-400"
                >
                  產生字卡數
                </label>
                <select
                  id="yt-count-select"
                  value={cardCount}
                  onChange={(e) => setCardCount(Number(e.target.value))}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-zinc-900 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-400"
                >
                  <option value={15}>15 張（精華）</option>
                  <option value={20}>20 張（推薦）</option>
                  <option value={30}>30 張（完整）</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="yt-topic-input"
                  className="mb-1 block text-[11px] font-semibold text-stone-600 dark:text-zinc-400"
                >
                  主題標籤（選填）
                </label>
                <input
                  id="yt-topic-input"
                  type="text"
                  value={topicHint}
                  onChange={(e) => setTopicHint(e.target.value)}
                  placeholder="留空由 AI 自動分類"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-400 dark:focus:bg-zinc-900"
                />
              </div>
            </div>

            {(needManualTranscript || transcriptText.length > 0) && (
              <div>
                <label
                  htmlFor="yt-transcript-input"
                  className="mb-1 block text-xs font-semibold text-amber-800 dark:text-amber-300"
                >
                  {language === 'ja'
                    ? '貼上日文逐字稿 / 學習筆記（推薦純文字，最多 30,000 字元）'
                    : '貼上英文逐字稿 / 學習筆記（推薦純文字，最多 30,000 字元）'}
                </label>
                <textarea
                  id="yt-transcript-input"
                  value={transcriptText}
                  onChange={(e) => setTranscriptText(e.target.value)}
                  rows={5}
                  placeholder={
                    language === 'ja'
                      ? '[00:15] 貼上你在 YouTube「顯示逐字稿」複製的日文內容或個人筆記...'
                      : '[00:15] 貼上你在 YouTube「顯示逐字稿」複製的英文內容或個人筆記...'
                  }
                  className="w-full rounded-2xl border border-amber-200 bg-amber-50/40 p-3 text-xs text-zinc-800 outline-none focus:border-zinc-900 focus:bg-white dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-amber-500 dark:focus:bg-zinc-900"
                />
              </div>
            )}

            {!needManualTranscript && (
              <button
                type="button"
                onClick={() => setNeedManualTranscript(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <Sparkles className="h-3 w-3" />
                貼上逐字稿（最合規・省 50 倍額度・推薦長影片）
              </button>
            )}

            {/* Opt-in Official Vertex AI Direct Video Mode + Hover/Tap Cost & Video Length Cap Warning */}
            <div className="relative rounded-2xl border border-stone-200/90 bg-stone-50/90 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/70">
              <div className="flex items-start justify-between gap-2">
                <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-stone-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={allowDirectVideo}
                    onChange={(e) => setAllowDirectVideo(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-zinc-900 dark:accent-emerald-500"
                  />
                  <span>
                    未貼逐字稿時，允許 Vertex AI 官方直接分析公開影片
                    <span className="ml-1 font-semibold text-amber-700 dark:text-amber-400">（耗費較高）</span>
                  </span>
                </label>

                <div className="group relative shrink-0">
                  <button
                    type="button"
                    aria-label="查看影片長度與月額度警示"
                    aria-expanded={showCostTooltip}
                    onClick={() => setShowCostTooltip((v) => !v)}
                    className="inline-flex items-center gap-0.5 rounded-full bg-amber-100/90 px-2 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-200 dark:bg-amber-950/80 dark:text-amber-300 dark:hover:bg-amber-900/70"
                  >
                    <Info className="h-3 w-3" />
                    額度警示
                  </button>

                  <div
                    role="tooltip"
                    className={`${
                      showCostTooltip ? 'block' : 'hidden group-hover:block'
                    } absolute right-0 bottom-full z-30 mb-2 w-72 rounded-2xl border border-amber-200 bg-zinc-900 p-3 text-[11px] leading-relaxed text-zinc-100 shadow-xl dark:border-amber-700/70 dark:bg-zinc-950`}
                  >
                    <p className="mb-1.5 flex items-center gap-1 font-bold text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      影片長度 vs 每月額度（Spend Cap）估算
                    </p>
                    <ul className="space-y-1 text-zinc-200">
                      <li>
                        • <strong className="text-emerald-300">純文字逐字稿</strong>：1 小時約 1.2 萬 tokens，月額度可轉 <strong>200+ 支長片</strong>。
                      </li>
                      <li>
                        • <strong className="text-amber-300">直接看影片（每秒 ~300 tokens）</strong>：
                        <div className="mt-0.5 pl-2 text-[10px] text-zinc-300">
                          <div>5 分鐘短片：每月約 20–30 支達上限</div>
                          <div>20 分鐘影片：每月約 5–7 支達上限</div>
                          <div>60 分鐘長片：2–3 支即可能撞穿上限</div>
                        </div>
                      </li>
                    </ul>
                    <p className="mt-1.5 border-t border-zinc-700 pt-1.5 text-[10px] text-zinc-400">
                      💡 超過 10 分鐘影片建議貼逐字稿，或改用「進階：貼上 JSON」免費匯入。
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {localError && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-200"
              >
                <p>{localError}</p>
                {spendCapHit && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('json');
                      setLocalError(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-3 py-1 text-[11px] font-bold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    改用免費「貼上 JSON + Prompt 範本」→
                  </button>
                )}
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 rounded-2xl border border-stone-200 bg-stone-50 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                取消
              </button>
              <button
                type="button"
                disabled={submitting || !youtubeUrl.trim() || isQuotaBlocked}
                onClick={() => void handleYouTubeSubmit()}
                className="flex-1 rounded-2xl bg-zinc-900 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-45 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {submitting ? 'AI 萃取字卡中...' : '生成字卡'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Step 1: Copy External AI Prompt */}
            <div className="space-y-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/70 dark:bg-emerald-950/35">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                  ① 複製 AI Prompt（貼給 Gemini / ChatGPT）
                </span>
                <div className="flex items-center gap-1 rounded-full bg-white p-0.5 text-[10px] font-bold ring-1 ring-emerald-200 dark:bg-zinc-900 dark:ring-emerald-800/70">
                  <button
                    type="button"
                    onClick={() => handleSelectLanguage('en')}
                    className={`rounded-full px-2 py-0.5 transition ${
                      language === 'en'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    🇺🇸 EN
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectLanguage('ja')}
                    className={`rounded-full px-2 py-0.5 transition ${
                      language === 'ja'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-stone-600 dark:text-zinc-400'
                    }`}
                  >
                    🇯🇵 JA
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="選填：貼上 YouTube 連結（自動帶入原片網址）"
                  className="min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-2.5 py-2 text-[11px] text-zinc-900 outline-none focus:border-zinc-900 dark:border-emerald-800/70 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-[11px] font-bold text-white transition hover:bg-emerald-700 active:scale-95"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      已複製
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      複製 Prompt
                    </>
                  )}
                </button>
              </div>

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
        )}
      </div>
    </div>
  );
}
