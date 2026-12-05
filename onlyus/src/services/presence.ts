import { supabase } from '@/lib/supabase';
import type { Message, UserRole } from '@/types/models';

export interface PresenceSnapshot {
  online: boolean;
  lastSeen: string;
  typing: boolean;
  inChat: boolean;
  source: 'supabase' | 'broadcast';
}

export function formatWhatsAppLastSeen(online: boolean, lastSeenIso: string): string {
  if (online) return 'online';
  const d = new Date(lastSeenIso);
  if (Number.isNaN(d.getTime())) return 'offline';
  const now = new Date();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) {
    return `last seen today at ${timeStr}`;
  }
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) {
    return `last seen yesterday at ${timeStr}`;
  }
  return `last seen ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${timeStr}`;
}

export function generatePairCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return `ONLYUS-${Array.from(bytes, (b) => chars[b % chars.length]).join('')}`;
  }
  const num = Math.floor(100000 + Math.random() * 900000);
  return `ONLYUS-${num}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dual-layer presence & live message sync adapter scoped by couple/room key:
 * 1) Uses Supabase Realtime Presence + Broadcast keyed by real user UUID (when signed in)
 *    or local role (`me`/`partner`) in prototype mode.
 * 2) Mirrors via BroadcastChannel on the same device for instant local testing.
 */
export class OpenPresenceClient {
  private role: UserRole;
  private roomKey: string;
  private myUserId?: string;
  private partnerUserId?: string;
  private onPartnerUpdate: (snap: PresenceSnapshot) => void;
  private onIncomingMessage?: (msg: Message) => void;
  private bc: BroadcastChannel | null = null;
  private channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  private subscribed = false;
  private lastTypingState: boolean | null = null;
  private invisible = false;

  constructor(
    role: UserRole,
    roomKey: string,
    onPartnerUpdate: (snap: PresenceSnapshot) => void,
    onIncomingMessage?: (msg: Message) => void,
    myUserId?: string,
    partnerUserId?: string
  ) {
    this.role = role;
    this.roomKey = (roomKey || generatePairCode()).trim().toUpperCase();
    this.onPartnerUpdate = onPartnerUpdate;
    this.onIncomingMessage = onIncomingMessage;
    this.myUserId = myUserId && UUID_RE.test(myUserId) ? myUserId : undefined;
    this.partnerUserId = partnerUserId && UUID_RE.test(partnerUserId) ? partnerUserId : undefined;
  }

  private get myPresenceKey(): string {
    return this.myUserId ?? this.role;
  }

  private isSelfEvent(senderId?: string, senderRole?: UserRole): boolean {
    if (this.myUserId && senderId) {
      return senderId === this.myUserId;
    }
    return senderRole === this.role;
  }

  start(inChat = true): void {
    const partnerRole: UserRole = this.role === 'me' ? 'partner' : 'me';
    const topic = `onlyus-room-${this.roomKey}`;

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(topic);
      this.bc.onmessage = (ev) => {
        const data = ev.data as
          | {
              type?: 'presence' | 'message';
              role?: UserRole;
              senderId?: string;
              snap?: PresenceSnapshot;
              msg?: Message;
            }
          | undefined;
        if (!data || this.isSelfEvent(data.senderId, data.role)) return;
        if (data.type === 'message' && data.msg) {
          this.onIncomingMessage?.(data.msg);
        } else if (data.snap) {
          this.onPartnerUpdate({ ...data.snap, source: 'broadcast' });
        }
      };
      this.publishBroadcast(inChat, false);
    }

    if (supabase) {
      try {
        this.channel = supabase.channel(topic, {
          config: { presence: { key: this.myPresenceKey } },
        });
        this.channel
          .on('presence', { event: 'sync' }, () => {
            if (!this.channel) return;
            const state = this.channel.presenceState<{
              userId?: string;
              online: boolean;
              lastSeen: string;
              typing: boolean;
              inChat: boolean;
            }>();

            let entries = this.partnerUserId ? state[this.partnerUserId] : state[partnerRole];
            if (!entries || entries.length === 0) {
              // Find any other participant in this private room if partnerUserId wasn't hydrated yet
              for (const [key, list] of Object.entries(state)) {
                if (key !== this.myPresenceKey && list.length > 0) {
                  entries = list;
                  break;
                }
              }
            }

            if (entries && entries.length > 0) {
              const latest = entries[entries.length - 1];
              this.onPartnerUpdate({
                online: Boolean(latest.online),
                lastSeen: latest.lastSeen || new Date().toISOString(),
                typing: Boolean(latest.typing),
                inChat: Boolean(latest.inChat),
                source: 'supabase',
              });
            }
          })
          .on('broadcast', { event: 'chat_message' }, (payload) => {
            const p = payload.payload as { role?: UserRole; senderId?: string; msg?: Message } | undefined;
            if (p?.msg && !this.isSelfEvent(p.senderId, p.role)) {
              this.onIncomingMessage?.(p.msg);
            }
          })
          .subscribe(async (status) => {
            this.subscribed = status === 'SUBSCRIBED';
            if (this.subscribed && this.channel) {
              await this.channel.track({
                userId: this.myPresenceKey,
                online: !this.invisible,
                lastSeen: new Date().toISOString(),
                typing: Boolean(this.lastTypingState),
                inChat,
              });
            }
          });
      } catch {
        // Fallback to BroadcastChannel
      }
    }
  }

  broadcastMessage(msg: Message): void {
    this.bc?.postMessage({ type: 'message', role: this.role, senderId: this.myPresenceKey, msg });
    if (this.channel && this.subscribed) {
      void this.channel.send({
        type: 'broadcast',
        event: 'chat_message',
        payload: { role: this.role, senderId: this.myPresenceKey, msg },
      });
    }
  }

  setInvisible(invisible: boolean, inChat = true): void {
    if (this.invisible === invisible) return;
    this.invisible = invisible;
    this.publishBroadcast(inChat, false);
    if (this.channel && this.subscribed) {
      void this.channel.track({
        userId: this.myPresenceKey,
        online: !invisible,
        lastSeen: new Date().toISOString(),
        typing: false,
        inChat,
      });
    }
  }

  setTyping(typing: boolean, inChat = true): void {
    if (this.lastTypingState === typing) return;
    this.lastTypingState = typing;
    this.publishBroadcast(inChat, typing);
    if (this.channel && this.subscribed) {
      void this.channel.track({
        userId: this.myPresenceKey,
        online: !this.invisible,
        lastSeen: new Date().toISOString(),
        typing,
        inChat,
      });
    }
  }

  private publishBroadcast(inChat: boolean, typing: boolean): void {
    this.bc?.postMessage({
      type: 'presence',
      role: this.role,
      senderId: this.myPresenceKey,
      snap: {
        online: !this.invisible,
        lastSeen: new Date().toISOString(),
        typing,
        inChat,
        source: 'broadcast',
      } satisfies PresenceSnapshot,
    });
  }

  stop(): void {
    this.subscribed = false;
    this.lastTypingState = null;
    this.bc?.close();
    this.bc = null;
    if (this.channel && supabase) {
      void supabase.removeChannel(this.channel);
      this.channel = null;
    }
  }
}
