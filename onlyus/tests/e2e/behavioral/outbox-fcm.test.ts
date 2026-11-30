// @vitest-environment jsdom
import { act, createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COPY } from '@/copy';
import ChatPage from '@/features/chat/ChatPage';
import {
  enqueueOutbox,
  flushOutbox,
  getOutboxItems,
  removeOutboxItem,
  updateOutboxItem,
} from '@/features/chat/outbox';
import { registerAndroidFcmPush } from '@/features/native/capacitorBridge';
import { useAppStore } from '@/stores/useAppStore';
import type { Message, OutboxItem } from '@/types/models';
import { emitPushEvent, registerCalls, renderIntoDom, setMockPlatform } from './setup';

function makeOutboxItem(overrides: Partial<OutboxItem> = {}): OutboxItem {
  const id = overrides.client_id ?? `cid-${Math.random().toString(36).slice(2, 10)}`;
  return {
    client_id: id,
    conversation_id: '00000000-0000-4000-8000-000000000001',
    sender_id: 'user-me',
    kind: 'text',
    body: 'Offline love note',
    reply_to_id: null,
    expires_at: null,
    status: 'pending',
    attempts: 0,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('Behavioral E2E — IndexedDB Outbox Queue, Store Retry & FCM Bridge (F9–F11)', () => {
  beforeEach(async () => {
    const leftover = await getOutboxItems();
    for (const item of leftover) {
      await removeOutboxItem(item.client_id);
    }
  });

  it('enqueues and flushes outbox items through sending -> sent (removed from IDB)', async () => {
    const item = makeOutboxItem({ client_id: 'cid-happy-1' });
    await enqueueOutbox(item);

    const before = await getOutboxItems();
    expect(before.some((x) => x.client_id === 'cid-happy-1')).toBe(true);

    const observedStatuses: string[] = [];
    await flushOutbox(async (curr) => {
      const inDb = (await getOutboxItems()).find((x) => x.client_id === curr.client_id);
      if (inDb) observedStatuses.push(inDb.status);
      return { ok: true };
    });

    expect(observedStatuses).toContain('sending');
    const after = await getOutboxItems();
    expect(after.some((x) => x.client_id === 'cid-happy-1')).toBe(false);
  });

  it('aborts flushOutbox when navigator.onLine === false and flushes once online returns', async () => {
    const item = makeOutboxItem({ client_id: 'cid-offline-1' });
    await enqueueOutbox(item);

    Object.defineProperty(navigator, 'onLine', { configurable: true, writable: true, value: false });
    let sendCount = 0;
    await flushOutbox(async () => {
      sendCount++;
      return { ok: true };
    });

    expect(sendCount).toBe(0);
    expect((await getOutboxItems()).some((x) => x.client_id === 'cid-offline-1')).toBe(true);

    Object.defineProperty(navigator, 'onLine', { configurable: true, writable: true, value: true });
    await flushOutbox(async () => {
      sendCount++;
      return { ok: true };
    });

    expect(sendCount).toBe(1);
    expect((await getOutboxItems()).some((x) => x.client_id === 'cid-offline-1')).toBe(false);
  });

  it('transitions to failed with incremented attempts and preserved lastError on transport failure', async () => {
    const item = makeOutboxItem({ client_id: 'cid-fail-1' });
    await enqueueOutbox(item);

    await flushOutbox(async () => ({ ok: false, error: '503 Service Unavailable' }));

    const after = await getOutboxItems();
    const failed = after.find((x) => x.client_id === 'cid-fail-1');
    expect(failed).toBeDefined();
    expect(failed!.status).toBe('failed');
    expect(failed!.attempts).toBe(1);
    expect(failed!.lastError).toBe('503 Service Unavailable');

    await removeOutboxItem('cid-fail-1');
  });

  it('skips items currently in status === "sending" to avoid duplicate concurrent delivery', async () => {
    const sendingItem = makeOutboxItem({ client_id: 'cid-sending-guard', status: 'sending' });
    await enqueueOutbox(sendingItem);

    let called = 0;
    await flushOutbox(async (curr) => {
      if (curr.client_id === 'cid-sending-guard') called++;
      return { ok: true };
    });

    expect(called).toBe(0);
    await updateOutboxItem('cid-sending-guard', { status: 'failed' });
    await removeOutboxItem('cid-sending-guard');
  });

  it('queues offline media blobs cleanly in onlyus-chat-db', async () => {
    const sampleBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    const mediaBlob = new Blob([sampleBytes], { type: 'image/png' });
    const item = makeOutboxItem({
      client_id: 'cid-media-blob-1',
      kind: 'image',
      body: 'Offline snap',
      payload: { mediaBlob, fileName: 'snap.png' },
    });
    await enqueueOutbox(item);

    const stored = (await getOutboxItems()).find((x) => x.client_id === 'cid-media-blob-1');
    expect(stored).toBeDefined();
    expect(stored!.payload?.fileName).toBe('snap.png');
    expect(stored!.payload?.mediaBlob).toBeDefined();

    await removeOutboxItem('cid-media-blob-1');
  });

  it('useAppStore maintains unified client_id parity and exposes retryOutboxMessage without duplicating messages', async () => {
    useAppStore.getState().resetDemoData();
    const storeState = useAppStore.getState() as unknown as Record<string, unknown>;
    expect(typeof storeState.retryOutboxMessage).toBe('function');

    const beforeCount = useAppStore.getState().messages.length;
    useAppStore.getState().sendMessage({ kind: 'text', body: 'Hello from outbox test' });
    const messagesAfterSend = useAppStore.getState().messages;
    expect(messagesAfterSend.length).toBe(beforeCount + 1);

    const latest = messagesAfterSend[messagesAfterSend.length - 1];
    expect(typeof latest.client_id).toBe('string');
    expect(latest.client_id.length).toBeGreaterThan(8);

    const retryFn = storeState.retryOutboxMessage as (clientId: string) => Promise<void>;
    await retryFn(latest.client_id);

    const matching = useAppStore.getState().messages.filter((m) => m.client_id === latest.client_id);
    expect(matching.length).toBe(1);
  });

  it('registerAndroidFcmPush returns false on web and emits FCM token on native Android', async () => {
    setMockPlatform('web');
    const webTokens: string[] = [];
    const webResult = await registerAndroidFcmPush((t) => webTokens.push(t));
    expect(webResult).toBe(false);
    expect(webTokens.length).toBe(0);

    setMockPlatform('android');
    const nativeTokens: string[] = [];
    const nativeResult = await registerAndroidFcmPush((t) => nativeTokens.push(t));
    expect(nativeResult).toBe(true);
    expect(registerCalls.length).toBeGreaterThanOrEqual(1);

    emitPushEvent('registration', { value: 'fcm-test-token-2026' });
    expect(nativeTokens).toContain('fcm-test-token-2026');
  });

  it('updateOutboxItem is a safe no-op for non-existent clientId', async () => {
    await expect(updateOutboxItem('does-not-exist', { status: 'failed' })).resolves.toBeUndefined();
    const items = await getOutboxItems();
    expect(items.some((x) => x.client_id === 'does-not-exist')).toBe(false);
  });

  it('ChatPage renders visible outbox states and invokes retryOutboxMessage on tap-to-retry', async () => {
    useAppStore.getState().resetDemoData();
    const role = useAppStore.getState().currentUserRole ?? 'me';
    const meId = useAppStore.getState().profiles[role].id;
    const storeRecord = useAppStore.getState() as unknown as Record<string, unknown>;
    const originalRetry = storeRecord.retryOutboxMessage;
    const retrySpy = vi.fn(async () => {});

    const makeMsg = (clientId: string, outboxStatus: 'queued' | 'sending' | 'sent' | 'failed', body: string) =>
      ({
        id: `msg-${clientId}`,
        conversation_id: '00000000-0000-4000-8000-000000000001',
        sender_id: meId,
        client_id: clientId,
        kind: 'text',
        body,
        reply_to_id: null,
        reactions: [],
        edited_at: null,
        deleted_at: null,
        pinned_at: null,
        delivered_at: null,
        read_at: null,
        expires_at: null,
        created_at: new Date().toISOString(),
        outbox_status: outboxStatus,
      }) as unknown as Message;

    useAppStore.setState({
      messages: [
        makeMsg('cid-ui-queued', 'queued', 'Msg queued'),
        makeMsg('cid-ui-sending', 'sending', 'Msg sending'),
        makeMsg('cid-ui-sent', 'sent', 'Msg sent'),
        makeMsg('cid-ui-failed', 'failed', 'Msg failed'),
      ],
      ...(typeof originalRetry === 'function' ? { retryOutboxMessage: retrySpy } : {}),
    } as Record<string, unknown>);

    const { container, unmount } = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(ChatPage, { onOpenNotifications: () => {} }))
    );

    try {
      expect(container.textContent).toContain(COPY.outbox.queued);
      expect(container.textContent).toContain(COPY.outbox.sending);
      expect(container.textContent).toContain(COPY.outbox.sent);
      expect(container.textContent).toContain(COPY.outbox.failed);

      const retryButton = Array.from(container.querySelectorAll('button')).find((b) =>
        (b.textContent || '').includes(COPY.outbox.failed)
      );
      expect(retryButton, 'Expected clickable tap-to-retry button for failed message').toBeDefined();

      await act(async () => {
        retryButton!.click();
      });

      if (typeof originalRetry === 'function') {
        expect(retrySpy).toHaveBeenCalledWith('cid-ui-failed');
      }
    } finally {
      if (typeof originalRetry === 'function') {
        useAppStore.setState({ retryOutboxMessage: originalRetry } as Record<string, unknown>);
      }
      await unmount();
    }
  });
});
