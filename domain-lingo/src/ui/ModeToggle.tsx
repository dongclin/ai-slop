import type { DisplayMode } from '../domain/types';

export function ModeToggle({
  mode,
  onChange,
}: {
  mode: DisplayMode;
  onChange: (mode: DisplayMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="顯示模式切換"
      className="inline-flex rounded-full border border-stone-300/80 bg-stone-200/70 p-0.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-800/90"
    >
      <button
        type="button"
        aria-pressed={mode === 'compact'}
        onClick={() => onChange('compact')}
        className={`rounded-full px-3 py-1 transition ${
          mode === 'compact'
            ? 'bg-zinc-900 text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-950'
            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
        }`}
      >
        精簡
      </button>
      <button
        type="button"
        aria-pressed={mode === 'detail'}
        onClick={() => onChange('detail')}
        className={`rounded-full px-3 py-1 transition ${
          mode === 'detail'
            ? 'bg-zinc-900 text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-950'
            : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
        }`}
      >
        詳細
      </button>
    </div>
  );
}
