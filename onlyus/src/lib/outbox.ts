/**
 * Pure offline-first outbox state machine & retry backoff helpers.
 * Spec (AGENTS.md §1.4 & §5):
 * - Writes go through the outbox queue in chronological FIFO order
 * - Retry backoff: 1s, 2s, 4s, 8s, 16s, capped at 30s
 * - Idempotent enqueue by client_id (never duplicates already-queued rows)
 */

import type { OutboxItem } from '@/types/models';

export const OUTBOX_BACKOFF_BASE_MS = 1000;
export const OUTBOX_BACKOFF_MAX_MS = 30_000;

export function computeRetryDelayMs(attempts: number): number {
  if (attempts <= 0) return OUTBOX_BACKOFF_BASE_MS;
  return Math.min(OUTBOX_BACKOFF_MAX_MS, OUTBOX_BACKOFF_BASE_MS * 2 ** (attempts - 1));
}

function compareOutboxOrder(a: OutboxItem, b: OutboxItem): number {
  const timeCmp = a.created_at.localeCompare(b.created_at);
  return timeCmp !== 0 ? timeCmp : a.client_id.localeCompare(b.client_id);
}

export function enqueueOutboxItem(queue: readonly OutboxItem[], item: OutboxItem): OutboxItem[] {
  const existingIdx = queue.findIndex((q) => q.client_id === item.client_id);
  if (existingIdx >= 0) {
    return [...queue];
  }
  return [...queue, item].sort(compareOutboxOrder);
}

export function markOutboxItemSending(queue: readonly OutboxItem[], clientId: string): OutboxItem[] {
  return queue.map((item) => (item.client_id === clientId ? { ...item, status: 'sending' } : item));
}

export function markOutboxItemSent(queue: readonly OutboxItem[], clientId: string): OutboxItem[] {
  return queue.filter((item) => item.client_id !== clientId);
}

export function markOutboxItemFailed(
  queue: readonly OutboxItem[],
  clientId: string,
  error = 'Network error'
): OutboxItem[] {
  return queue.map((item) =>
    item.client_id === clientId
      ? {
          ...item,
          status: 'failed',
          attempts: (item.attempts || 0) + 1,
          lastError: error,
        }
      : item
  );
}

export function getReadyOutboxItems(queue: readonly OutboxItem[]): OutboxItem[] {
  return [...queue].filter((item) => item.status !== 'sending').sort(compareOutboxOrder);
}

export interface FlushOutboxSummary {
  queue: OutboxItem[];
  sentIds: string[];
  failedIds: string[];
  skippedOffline: boolean;
}

export async function flushOutboxQueue(
  queue: readonly OutboxItem[],
  sendFn: (item: OutboxItem) => Promise<{ ok: boolean; error?: string }>,
  isOnline = true
): Promise<FlushOutboxSummary> {
  if (!isOnline) {
    return {
      queue: [...queue],
      sentIds: [],
      failedIds: [],
      skippedOffline: true,
    };
  }

  let nextQueue = [...queue];
  const sentIds: string[] = [];
  const failedIds: string[] = [];

  for (const item of getReadyOutboxItems(nextQueue)) {
    nextQueue = markOutboxItemSending(nextQueue, item.client_id);
    const result = await sendFn(item);
    if (result.ok) {
      nextQueue = markOutboxItemSent(nextQueue, item.client_id);
      sentIds.push(item.client_id);
    } else {
      nextQueue = markOutboxItemFailed(nextQueue, item.client_id, result.error ?? 'Network error');
      failedIds.push(item.client_id);
    }
  }

  return {
    queue: nextQueue,
    sentIds,
    failedIds,
    skippedOffline: false,
  };
}
