import type { MasteryBadgeInfo } from '../domain/scaffolding';

export function masteryBadgeClass(trend: MasteryBadgeInfo['trend']): string {
  switch (trend) {
    case 'rising':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80';
    case 'falling':
      return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80';
    case 'struggling':
      return 'bg-red-50 text-red-700 ring-1 ring-red-200/80';
    case 'new':
      return 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80';
    default:
      return 'bg-stone-100 text-stone-600 ring-1 ring-stone-200/80';
  }
}
