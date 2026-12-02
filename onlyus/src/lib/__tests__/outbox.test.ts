import { describe, expect, it, vi } from 'vitest';
import {
  OUTBOX_BACKOFF_MAX_MS,
  computeRetryDelayMs,
  enqueueOutboxItem,
  flushOutboxQueue,
  getReadyOutboxItems,
  markOutboxItemFailed,
} from '@/lib/outbox';
import type { OutboxItem } from '@/types/models';

function makeItem(index: number, createdAt?: string): OutboxItem {
  return {
    client_id: `cid-${index}`,
    conversation_id: 'conv-1',
    sender_id: 'user-1',
    kind: 'text',
    body: `Message ${index}`,
    reply_to_id: null,
    expires_at: null,
    status: 'pending',
    attempts: 0,
    created_at: createdAt ?? `2026-12-02T10:00:0${index}.000Z`,
  };
}

describe('outbox queue & backoff', () => {
  it('computes exponential retry backoff starting at 1s and capped at 30s', () => {
    expect(computeRetryDelayMs(0)).toBe(1_000);
    expect(computeRetryDelayMs(1)).toBe(1_000);
    expect(computeRetryDelayMs(2)).toBe(2_000);
    expect(computeRetryDelayMs(3)).toBe(4_000);
    expect(computeRetryDelayMs(4)).toBe(8_000);
    expect(computeRetryDelayMs(5)).toBe(16_000);
    expect(computeRetryDelayMs(6)).toBe(OUTBOX_BACKOFF_MAX_MS);
    expect(computeRetryDelayMs(10)).toBe(OUTBOX_BACKOFF_MAX_MS);
  });

  it('enqueues items in FIFO order without duplicating existing client_id', () => {
    let queue: OutboxItem[] = [];
    queue = enqueueOutboxItem(queue, makeItem(2, '2026-12-02T10:00:02.000Z'));
    queue = enqueueOutboxItem(queue, makeItem(1, '2026-12-02T10:00:01.000Z'));
    queue = enqueueOutboxItem(queue, makeItem(1, '2026-12-02T10:00:01.000Z'));

    expect(queue.map((x) => x.client_id)).toEqual(['cid-1', 'cid-2']);
  });

  it('skips flush offline and delivers 5 queued messages once in order upon reconnect', async () => {
    let queue: OutboxItem[] = [];
    for (let i = 1; i <= 5; i += 1) {
      queue = enqueueOutboxItem(queue, makeItem(i));
    }

    const sendFn = vi.fn(async () => ({ ok: true }));

    const offlineResult = await flushOutboxQueue(queue, sendFn, false);
    expect(offlineResult.skippedOffline).toBe(true);
    expect(offlineResult.queue).toHaveLength(5);
    expect(sendFn).not.toHaveBeenCalled();

    const onlineResult = await flushOutboxQueue(offlineResult.queue, sendFn, true);
    expect(onlineResult.skippedOffline).toBe(false);
    expect(onlineResult.sentIds).toEqual(['cid-1', 'cid-2', 'cid-3', 'cid-4', 'cid-5']);
    expect(onlineResult.failedIds).toEqual([]);
    expect(onlineResult.queue).toHaveLength(0);
    expect(sendFn).toHaveBeenCalledTimes(5);
  });

  it('keeps failed item once with incremented attempts and skips already sending items', async () => {
    let queue: OutboxItem[] = [makeItem(1), makeItem(2)];
    queue = markOutboxItemFailed(queue, 'cid-1', 'Timeout');
    expect(queue[0].status).toBe('failed');
    expect(queue[0].attempts).toBe(1);

    const sendingQueue: OutboxItem[] = [{ ...makeItem(3), status: 'sending' }, ...queue];
    expect(getReadyOutboxItems(sendingQueue).map((i) => i.client_id)).toEqual(['cid-1', 'cid-2']);

    const flusher = vi.fn(async (item: OutboxItem) =>
      item.client_id === 'cid-1' ? { ok: false, error: 'Offline' } : { ok: true }
    );
    const res = await flushOutboxQueue(queue, flusher, true);
    expect(res.sentIds).toEqual(['cid-2']);
    expect(res.failedIds).toEqual(['cid-1']);
    expect(res.queue).toHaveLength(1);
    expect(res.queue[0].attempts).toBe(2);
  });
});
