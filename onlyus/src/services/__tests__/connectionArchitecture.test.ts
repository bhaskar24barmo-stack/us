import { describe, expect, it, vi } from 'vitest';
import { broadcastCallSignal, subscribeCallSignals } from '@/services/callSignaling';
import { UUID_RE } from '@/services/connectionEngine';
import { OpenPresenceClient } from '@/services/presence';
import type { Message } from '@/types/models';

class FakeBroadcastChannel {
  static channels = new Map<string, Set<FakeBroadcastChannel>>();
  name: string;
  onmessage: ((ev: { data: unknown }) => void) | null = null;

  constructor(name: string) {
    this.name = name;
    const set = FakeBroadcastChannel.channels.get(name) ?? new Set();
    set.add(this);
    FakeBroadcastChannel.channels.set(name, set);
  }

  postMessage(data: unknown) {
    const peers = FakeBroadcastChannel.channels.get(this.name);
    if (!peers) return;
    for (const peer of peers) {
      if (peer !== this && peer.onmessage) {
        peer.onmessage({ data });
      }
    }
  }

  close() {
    FakeBroadcastChannel.channels.get(this.name)?.delete(this);
  }
}

describe('Unified connection architecture', () => {
  it('validates canonical UUID format', () => {
    expect(UUID_RE.test('c09e5a25-d817-4563-9d92-25928d999b76')).toBe(true);
    expect(UUID_RE.test('conv-onlyus-abc123')).toBe(false);
    expect(UUID_RE.test('user-me-default')).toBe(false);
  });

  it('routes call signals between two authenticated users who both have role=me', () => {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const userA = '11111111-1111-4111-8111-111111111111';
    const userB = '22222222-2222-4222-8222-222222222222';
    const roomKey = '33333333-3333-4333-8333-333333333333';

    const receivedA: string[] = [];
    const receivedB: string[] = [];

    const unsubA = subscribeCallSignals(roomKey, 'me', (p) => receivedA.push(p.type), userA);
    const unsubB = subscribeCallSignals(roomKey, 'me', (p) => receivedB.push(p.type), userB);

    broadcastCallSignal(roomKey, {
      type: 'call:ring',
      callId: 'call-1',
      kind: 'voice',
      fromRole: 'me',
      fromUserId: userA,
    });

    expect(receivedA).toEqual([]);
    expect(receivedB).toEqual(['call:ring']);

    unsubA();
    unsubB();
    vi.unstubAllGlobals();
  });

  it('delivers presence and chat broadcasts between two authenticated users both using role=me', () => {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const userA = '11111111-1111-4111-8111-111111111111';
    const userB = '22222222-2222-4222-8222-222222222222';
    const roomKey = '44444444-4444-4444-8444-444444444444';

    const partnerUpdatesForB: boolean[] = [];
    const messagesForB: string[] = [];

    const clientA = new OpenPresenceClient('me', roomKey, () => {}, undefined, userA, userB);
    const clientB = new OpenPresenceClient(
      'me',
      roomKey,
      (snap) => partnerUpdatesForB.push(snap.typing),
      (msg) => messagesForB.push(msg.body ?? ''),
      userB,
      userA
    );

    clientA.start(true);
    clientB.start(true);

    clientA.setTyping(true, true);
    clientA.broadcastMessage({
      id: 'm1',
      conversation_id: roomKey,
      sender_id: userA,
      client_id: '55555555-5555-4555-8555-555555555555',
      kind: 'text',
      body: 'Connected!',
      reply_to_id: null,
      reactions: [],
      edited_at: null,
      deleted_at: null,
      pinned_at: null,
      delivered_at: null,
      read_at: null,
      expires_at: null,
      created_at: new Date().toISOString(),
    } satisfies Message);

    expect(partnerUpdatesForB).toContain(true);
    expect(messagesForB).toEqual(['Connected!']);

    clientA.stop();
    clientB.stop();
    vi.unstubAllGlobals();
  });
});
