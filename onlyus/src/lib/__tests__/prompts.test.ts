import { describe, expect, it } from 'vitest';
import { DAILY_REFLECTION_BANK, fnv1a32, promptOfTheDay } from '@/lib/prompts';

describe('Deterministic daily prompts', () => {
  it('hashes identical inputs deterministically', () => {
    expect(fnv1a32('couple-1:2026-12-02')).toBe(fnv1a32('couple-1:2026-12-02'));
  });

  it('returns identical prompt for both partners on the same day', () => {
    const pA = promptOfTheDay('couple-alpha', '2026-12-02T01:00:00Z');
    const pB = promptOfTheDay('couple-alpha', '2026-12-02T23:45:00Z');
    expect(pA).toBe(pB);
    expect(DAILY_REFLECTION_BANK).toContain(pA);
  });
});
