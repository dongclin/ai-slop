import type { MasteryBadgeInfo } from '../domain/scaffolding';

function xpFillTone(trend: MasteryBadgeInfo['trend']): string {
  switch (trend) {
    case 'struggling':
      return 'bg-gradient-to-r from-red-500 to-rose-400';
    case 'falling':
      return 'bg-gradient-to-r from-amber-500 to-amber-400';
    case 'new':
      return 'bg-sky-400';
    default:
      return 'bg-gradient-to-r from-emerald-500 to-teal-400';
  }
}

export function MasteryXpBar({ badge }: { badge: MasteryBadgeInfo }) {
  const clamped = Math.min(Math.max(Math.round(badge.weight), 0), 100);
  const fillPct =
    badge.trend === 'new' || clamped === 0 ? 0 : Math.max(12, clamped);

  return (
    <span
      title={badge.label}
      className="inline-flex shrink-0 items-center gap-1.5"
    >
      <span className="text-[10px] font-bold tracking-wider text-stone-400 uppercase dark:text-zinc-500">
        EXP
      </span>
      <span
        role="progressbar"
        aria-label={badge.label}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        data-trend={badge.trend}
        className="relative inline-flex h-1.5 w-16 overflow-hidden rounded-full bg-stone-200/85 ring-1 ring-inset ring-stone-300/45 dark:bg-zinc-800 dark:ring-zinc-700/70"
      >
        <span
          style={{ width: `${fillPct}%` }}
          className={`h-full rounded-full transition-all duration-300 ${xpFillTone(badge.trend)}`}
        />
      </span>
    </span>
  );
}
