import { describe, expect, it } from 'vitest';
import {
  countdownLabel,
  daysTogetherCount,
  differenceInCalendarDays,
  getNextMilestone,
} from '@/lib/dates';

describe('Date-only calendar math', () => {
  it('computes inclusive days together without timezone drift', () => {
    const ref = new Date(2026, 11, 2, 23, 55, 0); // Dec 2, 2026 23:55 local
    expect(daysTogetherCount('2026-12-02', ref)).toBe(1);
    expect(daysTogetherCount('2026-12-01', ref)).toBe(2);
    expect(daysTogetherCount('2025-12-02', ref)).toBe(366);
  });

  it('picks the next milestone and calculates days remaining', () => {
    expect(getNextMilestone(75)).toEqual({ targetDays: 100, daysLeft: 25 });
    expect(getNextMilestone(100)).toEqual({ targetDays: 100, daysLeft: 0 });
    expect(getNextMilestone(428)).toEqual({ targetDays: 500, daysLeft: 72 });
  });

  it('formats countdown labels as Today, Nd left, or Nd ago', () => {
    const ref = new Date(2026, 11, 2);
    expect(differenceInCalendarDays('2026-12-02', ref)).toBe(0);
    expect(countdownLabel('2026-12-02', ref)).toBe('Today');
    expect(countdownLabel('2026-12-10', ref)).toBe('8d left');
    expect(countdownLabel('2026-11-30', ref)).toBe('2d ago');
  });
});
