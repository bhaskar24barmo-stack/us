/**
 * Version-counter + field-level merge for shared couple records (notes, date plans, bucket items).
 */

export interface MergeResult<T extends Record<string, unknown>> {
  merged: T;
  hadConflict: boolean;
  conflictedFields: string[];
  deletedWins: boolean;
}

export function mergeCoupleRecord<T extends Record<string, unknown> & { deleted_at?: string | null; version?: number }>(
  base: T,
  localDraft: T,
  remoteFresh: T,
  ignoredKeys: readonly string[] = ['id', 'couple_id', 'version', 'updated_at']
): MergeResult<T> {
  if (remoteFresh.deleted_at && !localDraft.deleted_at) {
    return {
      merged: { ...remoteFresh },
      hadConflict: true,
      conflictedFields: ['deleted_at'],
      deletedWins: true,
    };
  }

  if (localDraft.deleted_at) {
    return {
      merged: { ...remoteFresh, deleted_at: localDraft.deleted_at, version: (remoteFresh.version ?? 1) + 1 },
      hadConflict: false,
      conflictedFields: [],
      deletedWins: true,
    };
  }

  const next = { ...remoteFresh } as Record<string, unknown>;
  const conflictedFields: string[] = [];
  const allKeys = new Set([...Object.keys(base), ...Object.keys(localDraft), ...Object.keys(remoteFresh)]);

  for (const key of allKeys) {
    if (ignoredKeys.includes(key)) continue;
    const baseVal = base[key];
    const localVal = localDraft[key];
    const remoteVal = remoteFresh[key];

    const localChanged = localVal !== baseVal;
    const remoteChanged = remoteVal !== baseVal;

    if (localChanged && !remoteChanged) {
      next[key] = localVal;
    } else if (localChanged && remoteChanged && localVal !== remoteVal) {
      // Remote partner edit wins deterministically on same-field clash, flagging conflict
      next[key] = remoteVal;
      conflictedFields.push(key);
    }
  }

  next.version = (remoteFresh.version ?? 1) + 1;

  return {
    merged: next as T,
    hadConflict: conflictedFields.length > 0,
    conflictedFields,
    deletedWins: false,
  };
}
