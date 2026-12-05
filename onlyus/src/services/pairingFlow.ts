import type { RealtimeChannel } from '@supabase/supabase-js';
import { extractPairCodeFromInput, isValidPairCode, normalizePairCode } from '@/lib/pairing';
import { supabase } from '@/lib/supabase';
import type { PartnerConnectionRequest } from '@/types/models';

export type PairSignalEvent =
  | { type: 'pair:request'; request: PartnerConnectionRequest }
  | {
      type: 'pair:approved';
      code: string;
      coupleId?: string;
      conversationId?: string;
      approverName: string;
      approverAvatar?: string | null;
      approverEmoji: string;
    }
  | { type: 'pair:declined'; code: string };

async function extractEdgeError(error: unknown, fallback: string): Promise<string> {
  if (!error || typeof error !== 'object') return fallback;
  const errObj = error as { message?: string; context?: Response };
  if (errObj.context && typeof errObj.context.clone === 'function') {
    try {
      const payload = (await errObj.context.clone().json()) as { error?: string; message?: string };
      if (payload?.error) return payload.error;
      if (payload?.message) return payload.message;
    } catch {
      // non-JSON response body
    }
  }
  return errObj.message || fallback;
}

export async function invokeCreatePairInvite(): Promise<{
  ok: boolean;
  unauthenticated?: boolean;
  coupleId?: string;
  conversationId?: string;
  code?: string;
  expiresAt?: string;
  alreadyPaired?: boolean;
  error?: string;
}> {
  if (!supabase) return { ok: false, unauthenticated: true };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return { ok: false, unauthenticated: true };
    const { data, error } = await supabase.functions.invoke('pair-create', {
      method: 'POST',
      body: { action: 'create' },
    });
    if (error || !data?.code) {
      return { ok: false, error: await extractEdgeError(error, 'Could not create invite code') };
    }
    return {
      ok: true,
      coupleId: String(data.couple_id ?? ''),
      conversationId: data.conversation_id ? String(data.conversation_id) : undefined,
      code: normalizePairCode(String(data.code)),
      expiresAt: data.expires_at ? String(data.expires_at) : undefined,
      alreadyPaired: Boolean(data.already_paired),
    };
  } catch (err) {
    return { ok: false, error: await extractEdgeError(err, 'Could not reach pairing service') };
  }
}

export async function invokeJoinPairInvite(rawInput: string): Promise<{
  ok: boolean;
  unauthenticated?: boolean;
  code?: string;
  status?: 'request_sent' | 'connected';
  requestId?: string;
  coupleId?: string;
  conversationId?: string;
  hostName?: string;
  hostAvatar?: string | null;
  hostEmoji?: string;
  error?: string;
}> {
  const code = extractPairCodeFromInput(rawInput);
  if (!code || !isValidPairCode(code)) {
    return { ok: false, error: 'Enter a valid 6-character pairing code or QR link.' };
  }
  if (!supabase) {
    return { ok: true, unauthenticated: true, code, status: 'request_sent' };
  }
  let hasSession = false;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    hasSession = Boolean(sessionData.session);
    if (!hasSession) {
      return { ok: true, unauthenticated: true, code, status: 'request_sent' };
    }
    const { data, error } = await supabase.functions.invoke('pair-join', {
      method: 'POST',
      body: { code, mode: 'request' },
    });
    if (error) {
      return { ok: false, error: await extractEdgeError(error, 'Could not verify invite code.') };
    }
    if (!data?.ok && !data?.joined) {
      return { ok: false, error: data?.error ?? 'Invite code was invalid or expired.' };
    }
    return {
      ok: true,
      code,
      status: data.status === 'connected' || data.joined ? 'connected' : 'request_sent',
      requestId: data.request_id ? String(data.request_id) : undefined,
      coupleId: data.couple_id ? String(data.couple_id) : undefined,
      conversationId: data.conversation_id ? String(data.conversation_id) : undefined,
      hostName: data.host_name ? String(data.host_name) : undefined,
      hostAvatar: data.host_avatar ? String(data.host_avatar) : null,
      hostEmoji: data.host_emoji ? String(data.host_emoji) : undefined,
    };
  } catch (err) {
    if (!hasSession) return { ok: true, unauthenticated: true, code, status: 'request_sent' };
    return { ok: false, error: await extractEdgeError(err, 'Could not reach pairing service.') };
  }
}

export async function invokeApprovePairRequest(requestId: string): Promise<{
  ok: boolean;
  coupleId?: string;
  conversationId?: string;
  pairCode?: string;
  error?: string;
}> {
  if (!supabase) return { ok: true };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return { ok: true };
    const { data, error } = await supabase.functions.invoke('pair-create', {
      method: 'POST',
      body: { action: 'approve', request_id: requestId },
    });
    if (error || !data?.ok) {
      return { ok: false, error: await extractEdgeError(error, data?.error ?? 'Could not approve request.') };
    }
    return {
      ok: true,
      coupleId: data.couple_id ? String(data.couple_id) : undefined,
      conversationId: data.conversation_id ? String(data.conversation_id) : undefined,
      pairCode: data.pair_code ? String(data.pair_code) : undefined,
    };
  } catch (err) {
    return { ok: false, error: await extractEdgeError(err, 'Could not approve connection request.') };
  }
}

export async function invokeDeclinePairRequest(requestId: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: true };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return { ok: true };
    const { error } = await supabase.functions.invoke('pair-create', {
      method: 'POST',
      body: { action: 'decline', request_id: requestId },
    });
    if (error) {
      return { ok: false, error: await extractEdgeError(error, 'Could not decline request.') };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: await extractEdgeError(err, 'Could not decline request.') };
  }
}

export async function invokeLeaveCouple(): Promise<void> {
  if (!supabase) return;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return;
    await supabase.functions.invoke('pair-create', {
      method: 'POST',
      body: { action: 'leave' },
    });
  } catch {
    // local unlink proceeds even if offline
  }
}

export async function checkServerCoupleMembership(): Promise<{
  authenticated: boolean;
  coupleId: string | null;
}> {
  if (!supabase) return { authenticated: false, coupleId: null };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (!userId) return { authenticated: false, coupleId: null };
    const { data, error } = await supabase
      .from('couple_members')
      .select('couple_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return { authenticated: true, coupleId: 'unknown' };
    return { authenticated: true, coupleId: data?.couple_id ? String(data.couple_id) : null };
  } catch {
    return { authenticated: false, coupleId: null };
  }
}

export function subscribePairHandshake(
  pairCode: string,
  myUserId: string,
  onEvent: (event: PairSignalEvent) => void
): { sendSignal: (event: PairSignalEvent) => Promise<void>; unsubscribe: () => void } {
  const normalized = normalizePairCode(pairCode);
  if (!supabase || !normalized || !isValidPairCode(normalized)) {
    return {
      sendSignal: async () => undefined,
      unsubscribe: () => undefined,
    };
  }

  let channel: RealtimeChannel | null = supabase.channel(`onlyus-pair-${normalized}`, {
    config: { broadcast: { self: false } },
  });
  let isSubscribed = false;

  channel
    .on('broadcast', { event: 'pair_signal' }, ({ payload }) => {
      const data = payload as { senderId?: string; signal?: PairSignalEvent } | undefined;
      if (!data?.signal || data.senderId === myUserId) return;
      onEvent(data.signal);
    })
    .subscribe((status) => {
      isSubscribed = status === 'SUBSCRIBED';
    });

  return {
    sendSignal: async (signal: PairSignalEvent) => {
      if (!channel) return;
      if (!isSubscribed) {
        await new Promise<void>((resolve) => {
          const started = Date.now();
          const check = () => {
            if (isSubscribed || !channel || Date.now() - started > 1800) {
              resolve();
            } else {
              setTimeout(check, 60);
            }
          };
          check();
        });
      }
      if (!channel) return;
      await channel.send({
        type: 'broadcast',
        event: 'pair_signal',
        payload: { senderId: myUserId, signal },
      });
    },
    unsubscribe: () => {
      isSubscribed = false;
      if (channel && supabase) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    },
  };
}
