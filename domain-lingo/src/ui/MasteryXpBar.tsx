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
      role="progressbar"
      aria-label={badge.label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      title={badge.label}
      data-trend={badge.trend}
      className="relative inline-flex h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-stone-200/85 ring-1 ring-inset ring-stone-300/45 sm:w-16 dark:bg-zinc-800 dark:ring-zinc-700/70"
    >
      <span
        style={{ width: `${fillPct}%` }}
        className={`h-full rounded-full transition-all duration-300 ${xpFillTone(badge.trend)}`}
      />
    </span>
  );
}
