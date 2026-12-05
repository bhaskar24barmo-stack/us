import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { AuraRingId, Profile } from '@/types/models';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ServerPartnerProfile {
  id: string;
  display_name: string;
  nickname: string;
  avatar_path: string | null;
  avatar_emoji: string;
  bio: string;
  status_text: string;
  accent_color: string;
  birthday: string;
  aura_ring: AuraRingId;
  online: boolean;
  last_seen: string;
  battery_level?: number | null;
  is_charging?: boolean;
}

export interface ServerConnectionState {
  authenticated: boolean;
  user_id?: string;
  me?: {
    id: string;
    display_name?: string;
    nickname?: string | null;
    avatar_path?: string | null;
    avatar_emoji?: string | null;
    bio?: string | null;
    status_text?: string | null;
    accent_color?: string | null;
    birthday?: string | null;
    aura_ring?: string | null;
  } | null;
  couple?: {
    id: string;
    conversation_id: string | null;
    pair_code: string | null;
    status: 'pending' | 'connected';
    started_on: string | null;
    member_count: number;
  } | null;
  partner?: ServerPartnerProfile | null;
  incoming_request?: {
    id: string;
    couple_id: string;
    code: string;
    requester_id: string;
    fromName: string;
    fromAvatar?: string | null;
    fromEmoji: string;
    fromBio?: string | null;
    requestedAt: string;
  } | null;
  outgoing_request?: {
    id: string;
    couple_id: string;
    status: string;
    created_at: string;
    responded_at?: string | null;
  } | null;
  invite_expires_at?: string | null;
}

export async function fetchServerConnectionState(): Promise<ServerConnectionState | null> {
  if (!supabase) return null;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.user?.id) {
      return { authenticated: false };
    }
    const { data, error } = await supabase.rpc('get_my_connection_state');
    if (error || !data) {
      return null;
    }
    return data as ServerConnectionState;
  } catch {
    return null;
  }
}

export async function syncProfilePatchToServer(
  userId: string,
  patch: Partial<Profile>
): Promise<void> {
  if (!supabase || !UUID_RE.test(userId)) return;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.user?.id !== userId) return;

    const payload: Record<string, unknown> = { id: userId };
    if (patch.display_name !== undefined && patch.display_name.trim()) {
      payload.display_name = patch.display_name.trim().slice(0, 40);
    }
    if (patch.nickname !== undefined) payload.nickname = patch.nickname;
    if (patch.avatar_path !== undefined) payload.avatar_path = patch.avatar_path;
    if (patch.avatar_emoji !== undefined) payload.avatar_emoji = patch.avatar_emoji;
    if (patch.bio !== undefined) payload.bio = patch.bio;
    if (patch.status_text !== undefined) payload.status_text = patch.status_text;
    if (patch.accent_color !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.accent_color)) {
      payload.accent_color = patch.accent_color;
    }
    if (patch.birthday !== undefined) {
      payload.birthday = patch.birthday && /^\d{4}-\d{2}-\d{2}$/.test(patch.birthday) ? patch.birthday : null;
    }
    if (patch.aura_ring !== undefined) payload.aura_ring = patch.aura_ring;

    if (Object.keys(payload).length <= 1) return;

    // Include required display_name fallback on upsert if not already in patch
    if (!payload.display_name) {
      const { data: existing } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', userId)
        .maybeSingle();
      payload.display_name = existing?.display_name || 'You';
    }

    await supabase.from('profiles').upsert(payload, { onConflict: 'id' });
  } catch {
    // Non-fatal offline tolerance
  }
}

export async function syncCoupleStartedOnToServer(
  coupleId: string | null | undefined,
  startedOn: string
): Promise<void> {
  if (!supabase || !coupleId || !UUID_RE.test(coupleId)) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startedOn)) return;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.user?.id) return;
    await supabase.from('couples').update({ started_on: startedOn }).eq('id', coupleId);
  } catch {
    // Ignore when offline
  }
}

export interface ConnectionRealtimeCallbacks {
  onConnectionChanged: () => void;
  onPartnerProfileUpdated?: (patch: Partial<Profile>) => void;
  onPartnerPresenceUpdated?: (patch: { online: boolean; last_seen: string }) => void;
}

/**
 * Maintains live database subscriptions for pairing state, partner profile updates,
 * and partner online presence, with automatic re-hydration on network/visibility resume.
 */
export function subscribeConnectionRealtime(
  params: {
    userId: string;
    coupleId: string | null;
    partnerId: string | null;
  },
  callbacks: ConnectionRealtimeCallbacks
): () => void {
  if (!supabase || !UUID_RE.test(params.userId)) {
    return () => undefined;
  }

  const channels: RealtimeChannel[] = [];
  const { userId, coupleId, partnerId } = params;
  let connTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerConnChange = () => {
    if (connTimer) clearTimeout(connTimer);
    connTimer = setTimeout(() => {
      connTimer = null;
      callbacks.onConnectionChanged();
    }, 350);
  };

  const reqCh = supabase
    .channel(`conn-requests-${userId}-${coupleId ?? 'none'}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'pair_requests',
        filter: `requester_id=eq.${userId}`,
      },
      triggerConnChange
    );

  if (coupleId && UUID_RE.test(coupleId)) {
    reqCh
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pair_requests',
          filter: `couple_id=eq.${coupleId}`,
        },
        triggerConnChange
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'couple_members',
          filter: `couple_id=eq.${coupleId}`,
        },
        triggerConnChange
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'couples',
          filter: `id=eq.${coupleId}`,
        },
        triggerConnChange
      );
  }

  reqCh.subscribe();
  channels.push(reqCh);

  if (partnerId && UUID_RE.test(partnerId)) {
    const partnerCh = supabase
      .channel(`conn-partner-${partnerId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${partnerId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row) return;
          callbacks.onPartnerProfileUpdated?.({
            display_name: row.display_name ? String(row.display_name) : undefined,
            nickname: row.nickname !== undefined ? String(row.nickname ?? '') : undefined,
            avatar_path: row.avatar_path !== undefined ? (row.avatar_path as string | null) : undefined,
            avatar_emoji: row.avatar_emoji ? String(row.avatar_emoji) : undefined,
            bio: row.bio !== undefined ? String(row.bio ?? '') : undefined,
            status_text: row.status_text !== undefined ? String(row.status_text ?? '') : undefined,
            accent_color: row.accent_color ? String(row.accent_color) : undefined,
            aura_ring: (row.aura_ring as AuraRingId) || undefined,
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_presence',
          filter: `user_id=eq.${partnerId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row) return;
          callbacks.onPartnerPresenceUpdated?.({
            online: Boolean(row.is_online),
            last_seen: row.last_seen_at ? String(row.last_seen_at) : new Date().toISOString(),
          });
        }
      )
      .subscribe();
    channels.push(partnerCh);
  }

  const onResume = () => {
    if (document.visibilityState === 'visible') {
      triggerConnChange();
    }
  };
  const onOnline = () => {
    triggerConnChange();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onResume);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
  }

  return () => {
    if (connTimer) clearTimeout(connTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onResume);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', onOnline);
    }
    for (const ch of channels) {
      if (supabase) void supabase.removeChannel(ch);
    }
  };
}
