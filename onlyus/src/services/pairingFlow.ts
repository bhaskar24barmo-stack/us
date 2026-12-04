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
      approverName: string;
      approverAvatar?: string | null;
      approverEmoji: string;
    }
  | { type: 'pair:declined'; code: string };

export async function invokeCreatePairInvite(): Promise<{
  ok: boolean;
  coupleId?: string;
  code?: string;
  expiresAt?: string;
  error?: string;
}> {
  if (!supabase) return { ok: false };
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return { ok: false };
    const { data, error } = await supabase.functions.invoke('pair-create', { method: 'POST' });
    if (error || !data?.code) {
      return { ok: false, error: error?.message ?? 'Could not create invite code' };
    }
    return {
      ok: true,
      coupleId: String(data.couple_id ?? ''),
      code: normalizePairCode(String(data.code)),
      expiresAt: data.expires_at ? String(data.expires_at) : undefined,
    };
  } catch {
    return { ok: false };
  }
}

export async function invokeJoinPairInvite(rawInput: string): Promise<{
  ok: boolean;
  code?: string;
  coupleId?: string;
  error?: string;
}> {
  const code = extractPairCodeFromInput(rawInput);
  if (!code || !isValidPairCode(code)) {
    return { ok: false, error: 'Enter a valid 6-character pairing code or QR link.' };
  }
  if (!supabase) {
    return { ok: true, code };
  }
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      return { ok: true, code };
    }
    const { data, error } = await supabase.functions.invoke('pair-join', {
      method: 'POST',
      body: { code },
    });
    if (error) {
      return { ok: false, error: error.message || 'Could not verify invite code.' };
    }
    if (!data?.joined) {
      return { ok: false, error: 'Invite code was invalid or expired.' };
    }
    return {
      ok: true,
      code,
      coupleId: data.couple_id ? String(data.couple_id) : undefined,
    };
  } catch {
    return { ok: true, code };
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

  channel
    .on('broadcast', { event: 'pair_signal' }, ({ payload }) => {
      const data = payload as { senderId?: string; signal?: PairSignalEvent } | undefined;
      if (!data?.signal || data.senderId === myUserId) return;
      onEvent(data.signal);
    })
    .subscribe();

  return {
    sendSignal: async (signal: PairSignalEvent) => {
      if (!channel) return;
      await channel.send({
        type: 'broadcast',
        event: 'pair_signal',
        payload: { senderId: myUserId, signal },
      });
    },
    unsubscribe: () => {
      if (channel && supabase) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    },
  };
}
