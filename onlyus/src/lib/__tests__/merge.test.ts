import { describe, expect, it } from 'vitest';
import { mergeCoupleRecord } from '@/lib/merge';

describe('Versioned field-level record merge', () => {
  it('merges cleanly without conflict when only local edits occur', () => {
    const base = { id: '1', title: 'Dinner', body: 'Friday', pinned: false, version: 1 };
    const local = { ...base, title: 'Rooftop Dinner' };
    const remote = { ...base };
    const res = mergeCoupleRecord(base, local, remote);
    expect(res.hadConflict).toBe(false);
    expect(res.merged.title).toBe('Rooftop Dinner');
    expect(res.merged.version).toBe(2);
  });

  it('merges non-overlapping edits on different fields without conflict', () => {
    const base = { id: '1', title: 'Dinner', body: 'Friday', pinned: false, version: 1 };
    const local = { ...base, title: 'Candlelight Dinner' };
    const remote = { ...base, pinned: true, version: 2 };
    const res = mergeCoupleRecord(base, local, remote);
    expect(res.hadConflict).toBe(false);
    expect(res.merged.title).toBe('Candlelight Dinner');
    expect(res.merged.pinned).toBe(true);
    expect(res.merged.version).toBe(3);
  });

  it('flags conflict when both partners edit the same field differently', () => {
    const base = { id: '1', title: 'Dinner', body: 'Friday', version: 1 };
    const local = { ...base, title: 'Italian' };
    const remote = { ...base, title: 'Japanese', version: 2 };
    const res = mergeCoupleRecord(base, local, remote);
    expect(res.hadConflict).toBe(true);
    expect(res.conflictedFields).toEqual(['title']);
    expect(res.merged.title).toBe('Japanese');
  });

  it('lets remote delete win over local edit', () => {
    const base = { id: '1', title: 'Dinner', deleted_at: null as string | null, version: 1 };
    const local = { ...base, title: 'Updated' };
    const remote = { ...base, deleted_at: '2026-12-02T00:00:00Z', version: 2 };
    const res = mergeCoupleRecord(base, local, remote);
    expect(res.deletedWins).toBe(true);
    expect(res.merged.deleted_at).toBe('2026-12-02T00:00:00Z');
  });
});
