import { supabase } from '@/lib/supabase';
import type { CallKind, UserRole } from '@/types/models';

export type CallSignalPayload =
  | { type: 'call:ring'; callId: string; kind: CallKind; fromRole: UserRole; fromUserId?: string }
  | { type: 'call:accept'; callId: string; fromRole: UserRole; fromUserId?: string }
  | { type: 'call:decline'; callId: string; fromRole: UserRole; fromUserId?: string }
  | { type: 'call:end'; callId: string; fromRole: UserRole; fromUserId?: string }
  | { type: 'call:fallback-p2p'; callId: string; fromRole: UserRole; fromUserId?: string };

const activeChannels = new Map<string, { channel: ReturnType<NonNullable<typeof supabase>['channel']>; subscribed: boolean }>();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveTopic(roomKey: string): string {
  const clean = roomKey.trim();
  return `onlyus-call-${clean || 'local'}`;
}

export function prewarmAudioPlayback(): void {
  if (typeof window === 'undefined') return;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      const ctx = new Ctor();
      void ctx.resume().finally(() => {
        setTimeout(() => void ctx.close().catch(() => {}), 250);
      });
    }
  } catch {
    // ignore prewarm errors
  }
}

export function broadcastCallSignal(roomKey: string, payload: CallSignalPayload): void {
  if (!roomKey.trim()) return;
  const topic = resolveTopic(roomKey);

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(topic);
      bc.postMessage(payload);
      bc.close();
    }
  } catch {
    // Ignore BroadcastChannel restriction
  }

  if (supabase) {
    const entry = activeChannels.get(topic);
    if (entry) {
      if (entry.subscribed) {
        void entry.channel.send({ type: 'broadcast', event: 'call-signal', payload });
      } else if ('httpSend' in entry.channel && typeof entry.channel.httpSend === 'function') {
        void entry.channel.httpSend('call-signal', payload).catch(() => {
          void entry.channel.send({ type: 'broadcast', event: 'call-signal', payload });
        });
      } else {
        void entry.channel.send({ type: 'broadcast', event: 'call-signal', payload });
      }
    } else {
      const temp = supabase.channel(topic);
      if ('httpSend' in temp && typeof temp.httpSend === 'function') {
        void temp.httpSend('call-signal', payload).finally(() => {
          void supabase?.removeChannel(temp);
        });
      } else {
        temp.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void temp.send({ type: 'broadcast', event: 'call-signal', payload }).finally(() => {
              void supabase?.removeChannel(temp);
            });
          }
        });
      }
    }
  }
}

export function subscribeCallSignals(
  roomKey: string,
  myRole: UserRole,
  onSignal: (payload: CallSignalPayload) => void,
  myUserId?: string
): () => void {
  if (!roomKey.trim()) return () => {};
  const topic = resolveTopic(roomKey);
  let bc: BroadcastChannel | null = null;
  const hasRealUid = Boolean(myUserId && UUID_RE.test(myUserId));

  const handle = (payload: CallSignalPayload | undefined) => {
    if (!payload) return;
    if (hasRealUid && payload.fromUserId) {
      if (payload.fromUserId === myUserId) return;
    } else if (payload.fromRole === myRole) {
      return;
    }
    onSignal(payload);
  };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(topic);
      bc.onmessage = (ev) => handle(ev.data as CallSignalPayload);
    }
  } catch {
    // Ignore BroadcastChannel restriction
  }

  let sbChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (supabase) {
    const entry: { channel: ReturnType<NonNullable<typeof supabase>['channel']>; subscribed: boolean } = {
      channel: supabase.channel(topic),
      subscribed: false,
    };
    sbChannel = entry.channel;
    activeChannels.set(topic, entry);
    sbChannel
      .on('broadcast', { event: 'call-signal' }, ({ payload }) => {
        handle(payload as CallSignalPayload);
      })
      .subscribe((status) => {
        entry.subscribed = status === 'SUBSCRIBED';
      });
  }

  return () => {
    bc?.close();
    if (sbChannel && supabase) {
      const cur = activeChannels.get(topic);
      if (cur?.channel === sbChannel) activeChannels.delete(topic);
      void supabase.removeChannel(sbChannel);
    }
  };
}
