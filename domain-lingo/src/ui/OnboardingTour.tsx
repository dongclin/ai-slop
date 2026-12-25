import { BookMarked, Plus, Sparkles, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { MasteryXpBar } from './MasteryXpBar';
import { AI_LAUNCHERS } from './promptTemplate';

const DEMO_XP_BADGE = {
  label: '熟練 68% ↑',
  weight: 68,
  trend: 'rising' as const,
};

export function OnboardingTour({
  open,
  hasCards,
  onClose,
  onOpenImport,
}: {
  open: boolean;
  hasCards: boolean;
  onClose: () => void;
  onOpenImport?: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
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
  }, [open, onClose]);

  if (!open) return null;

  const aiNames = AI_LAUNCHERS.map((l) => l.label).join(' / ');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      data-testid="onboarding-tour-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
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
            id="onboarding-tour-title"
            className="inline-flex items-center gap-1.5 text-base font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            30 秒看懂玩法
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉導覽"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition hover:bg-stone-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="space-y-2.5">
          <li className="rounded-2xl border border-stone-200/80 bg-[#FAF9F5] p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              1. 零額度建卡
            </p>
            <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
              在新增教材選主題並一鍵開啟 {aiNames} 生成字卡，再貼回 JSON 匯入。
            </p>
          </li>

          <li className="rounded-2xl border border-stone-200/80 bg-[#FAF9F5] p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                2. 滑卡與熟練度成長
              </p>
              <MasteryXpBar badge={DEMO_XP_BADGE} />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
              左右滑動記錄理解程度、點卡翻面，系統會依熟練度自動調整練習題型。
            </p>
          </li>

          <li className="rounded-2xl border border-stone-200/80 bg-[#FAF9F5] p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
              <span>3. 篩選、收藏與備份</span>
              <BookMarked className="h-3.5 w-3.5 text-amber-500" />
            </p>
            <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
              可依領域或教材來源聚焦待複習卡片，點星號收進單字本並隨時匯出備份。
            </p>
          </li>
        </ol>

        <div className="mt-5 flex items-center gap-2">
          {!hasCards && onOpenImport && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImport();
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              新增教材
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`flex-1 rounded-2xl py-3 text-sm font-bold transition active:scale-[0.98] ${
              !hasCards && onOpenImport
                ? 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
                : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200'
            }`}
          >
            開始使用
          </button>
        </div>
      </div>
    </div>
  );
}
