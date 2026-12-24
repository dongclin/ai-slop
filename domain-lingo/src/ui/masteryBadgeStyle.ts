import type { MasteryBadgeInfo } from '../domain/scaffolding';

export function masteryBadgeClass(trend: MasteryBadgeInfo['trend']): string {
  switch (trend) {
    case 'rising':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70';
    case 'falling':
      return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70';
    case 'struggling':
      return 'bg-red-50 text-red-700 ring-1 ring-red-200/80 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800/70';
    case 'new':
      return 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70';
    default:
      return 'bg-stone-100 text-stone-600 ring-1 ring-stone-200/80 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700';
  }
}
