import { describe, expect, it, vi } from 'vitest';
import { broadcastCallSignal, subscribeCallSignals } from '@/services/callSignaling';
import { mapRowToMessage } from '@/services/chatSync';
import { UUID_RE } from '@/services/connectionEngine';
import {
  clearPendingMediaBlob,
  consumePendingMediaBlob,
  detectChatMediaKind,
  detectChatMediaKindAsync,
  registerPendingMediaBlob,
  resolveDownloadFilename,
  validateMediaFile,
  validateMediaFileAsync,
} from '@/services/mediaStorage';
import { OpenPresenceClient } from '@/services/presence';
import { useAppStore } from '@/stores/useAppStore';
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

  it('maps reactions, reply_preview, and storage_path from database message rows', () => {
    const mapped = mapRowToMessage({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      conversation_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      sender_id: '11111111-1111-4111-8111-111111111111',
      client_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      kind: 'image',
      body: 'Sunset snap',
      reply_to_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      payload: {
        media: {
          id: 'med-1',
          type: 'image',
          url: 'https://example.com/signed.jpg',
          storage_path: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/11111111/photo.jpg',
        },
        reply_preview: {
          id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          sender_id: '11111111-1111-4111-8111-111111111111',
          kind: 'text',
          body: 'Look outside',
        },
      },
      message_reactions: [
        { emoji: '❤️', user_id: '22222222-2222-4222-8222-222222222222', created_at: '2026-12-05T00:00:00Z' },
      ],
      created_at: '2026-12-05T00:01:00Z',
    });

    expect(mapped.media?.storage_path).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/11111111/photo.jpg');
    expect(mapped.reply_preview?.body).toBe('Look outside');
    expect(mapped.reactions).toHaveLength(1);
    expect(mapped.reactions[0].emoji).toBe('❤️');
  });

  it('creates self-replies with immediate matching UUID ids and updates realtime reactions', () => {
    useAppStore.setState({ currentUserRole: 'me' });
    const first = useAppStore.getState().sendMessage({ kind: 'text', body: 'Initial note' });
    expect(UUID_RE.test(first.id)).toBe(true);
    expect(first.id).toBe(first.client_id);

    const selfReply = useAppStore.getState().sendMessage({
      kind: 'text',
      body: 'Follow-up to myself',
      reply_to_id: first.id,
    });
    expect(selfReply.reply_to_id).toBe(first.id);
    expect(selfReply.reply_preview?.body).toBe('Initial note');

    useAppStore.getState().receiveReactionEvent('INSERT', {
      message_id: first.id,
      user_id: '22222222-2222-4222-8222-222222222222',
      emoji: '🔥',
    });
    const afterInsert = useAppStore.getState().messages.find((m) => m.id === first.id);
    expect(afterInsert?.reactions.some((r) => r.emoji === '🔥')).toBe(true);

    useAppStore.getState().receiveReactionEvent('DELETE', {
      message_id: first.id,
      user_id: '22222222-2222-4222-8222-222222222222',
      emoji: '🔥',
    });
    const afterDelete = useAppStore.getState().messages.find((m) => m.id === first.id);
    expect(afterDelete?.reactions.some((r) => r.emoji === '🔥')).toBe(false);
  });

  it('validates normalized photo/voice MIME types and file extension fallbacks', () => {
    const jpgCheck = validateMediaFile(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpg' }));
    expect(jpgCheck.ok).toBe(true);
    if (jpgCheck.ok) expect(jpgCheck.mimeType).toBe('image/jpeg');

    const heicCheck = validateMediaFile(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/heic' }));
    expect(heicCheck.ok).toBe(true);

    const opusVoiceCheck = validateMediaFile(
      new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm;codecs=opus' })
    );
    expect(opusVoiceCheck.ok).toBe(true);
    if (opusVoiceCheck.ok) expect(opusVoiceCheck.mimeType).toBe('audio/webm');

    const namedFile = new File([new Uint8Array([1, 2, 3])], 'voice-note.m4a', { type: '' });
    const extFallbackCheck = validateMediaFile(namedFile);
    expect(extFallbackCheck.ok).toBe(true);
    if (extFallbackCheck.ok) expect(extFallbackCheck.mimeType).toBe('audio/mp4');
  });

  it('detects photo/video kinds without MIME, resolves download filenames, and tracks retry blobs', () => {
    const emptyMimePhoto = new File([new Uint8Array([1, 2, 3])], 'IMG_2026.heic', { type: '' });
    const emptyMimeVideo = new File([new Uint8Array([1, 2, 3])], 'CLIP_01.mov', { type: '' });
    const badFile = new File([new Uint8Array([1, 2, 3])], 'notes.txt', { type: 'text/plain' });

    expect(detectChatMediaKind(emptyMimePhoto)).toBe('image');
    expect(detectChatMediaKind(emptyMimeVideo)).toBe('video');
    expect(detectChatMediaKind(badFile)).toBeNull();

    expect(resolveDownloadFilename('ONLYUS-1234.jpg', 'image/webp')).toBe('ONLYUS-1234.webp');
    expect(resolveDownloadFilename('ONLYUS-1234.jpg', '', 'conv/uid/snap.png')).toBe('ONLYUS-1234.png');

    const blob = new Blob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' });
    registerPendingMediaBlob('retry-id-1', blob);
    expect(consumePendingMediaBlob('retry-id-1')).toBe(blob);
    clearPendingMediaBlob('retry-id-1');
    expect(consumePendingMediaBlob('retry-id-1')).toBeNull();
  });

  it('sniffs JPEG and PNG magic bytes for extensionless Android picker files', async () => {
    const extensionlessJpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], '1000045123', {
      type: '',
    });
    const extensionlessPng = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      'photo_item',
      { type: 'application/octet-stream' }
    );

    expect(await detectChatMediaKindAsync(extensionlessJpeg)).toBe('image');
    const jpegCheck = await validateMediaFileAsync(extensionlessJpeg);
    expect(jpegCheck.ok).toBe(true);
    if (jpegCheck.ok) expect(jpegCheck.mimeType).toBe('image/jpeg');

    const pngCheck = await validateMediaFileAsync(extensionlessPng);
    expect(pngCheck.ok).toBe(true);
    if (pngCheck.ok) expect(pngCheck.mimeType).toBe('image/png');
  });
});
