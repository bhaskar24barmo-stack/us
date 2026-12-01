/**
 * Date-only calendar math so local time zones never shift day counts or countdowns.
 */

export const DEFAULT_MILESTONES = [100, 200, 365, 500, 730, 1000, 1500, 2000, 3650] as const;

function parseLocalDateOnly(isoOrDate: string): Date {
  const clean = isoOrDate.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = new Date(isoOrDate);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Number of whole calendar days elapsed from `startedOn` to `referenceDate` (inclusive, minimum 1).
 */
export function daysTogetherCount(startedOn: string, referenceDate: Date = new Date()): number {
  const start = parseLocalDateOnly(startedOn);
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const diffDays = Math.round((today.getTime() - start.getTime()) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/**
 * Whole calendar day difference between target date and reference date (>0 future, 0 today, <0 past).
 */
export function differenceInCalendarDays(targetIso: string, referenceDate: Date = new Date()): number {
  const target = parseLocalDateOnly(targetIso);
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/**
 * Next milestone count >= current `daysTogether` plus days remaining.
 */
export function getNextMilestone(daysTogether: number, milestones: readonly number[] = DEFAULT_MILESTONES): {
  targetDays: number;
  daysLeft: number;
} {
  const targetDays = milestones.find((m) => m >= daysTogether) ?? Math.ceil((daysTogether + 1) / 100) * 100;
  return {
    targetDays,
    daysLeft: Math.max(0, targetDays - daysTogether),
  };
}

/**
 * Canonical countdown label: 'Today' | '<d>d left' | '<d>d ago'.
 */
export function countdownLabel(targetIso: string, referenceDate: Date = new Date()): string {
  const d = differenceInCalendarDays(targetIso, referenceDate);
  if (d === 0) return 'Today';
  return d > 0 ? `${d}d left` : `${Math.abs(d)}d ago`;
}
