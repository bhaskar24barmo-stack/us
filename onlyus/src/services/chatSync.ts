import { supabase } from '@/lib/supabase';
import { getSignedMediaUrl, getSignedMediaUrls } from '@/services/mediaStorage';
import type { MemoryItem, Message, MessageKind, OutboxItem, Reaction } from '@/types/models';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function generateMessageUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function mapReactions(raw: unknown): Reaction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((r) => ({
      emoji: String(r.emoji || ''),
      user_id: String(r.user_id || ''),
      created_at: String(r.created_at || new Date().toISOString()),
    }))
    .filter((r) => Boolean(r.emoji && r.user_id));
}

export function mapRowToMessage(row: Record<string, unknown>): Message {
  const payload = (row.payload as Record<string, unknown>) || {};
  const media = (payload.media as Message['media']) || null;
  const replyPreview = (payload.reply_preview as Message['reply_preview']) || null;
  const reactions = mapReactions(row.message_reactions ?? payload.reactions);

  return {
    id: String(row.id),
    conversation_id: String(row.conversation_id),
    sender_id: String(row.sender_id),
    client_id: String(row.client_id),
    kind: (row.kind as MessageKind) ?? 'text',
    body: (row.body as string | null) ?? null,
    media,
    sticker_id: (payload.sticker_id as string) || null,
    gif_id: (payload.gif_id as string) || null,
    gif_url: (payload.gif_url as string) || null,
    gif_title: (payload.gif_title as string) || null,
    poll: (payload.poll as Message['poll']) || null,
    song: (payload.song as Message['song']) || null,
    saved_in_chat: Boolean(payload.saved_in_chat),
    is_snap: Boolean(payload.is_snap),
    snap_viewed: Boolean(payload.snap_viewed),
    revealed: Boolean(payload.revealed),
    reply_to_id: (row.reply_to_id as string | null) ?? replyPreview?.id ?? null,
    reply_preview: replyPreview,
    reactions,
    edited_at: (row.edited_at as string | null) ?? null,
    deleted_at: (row.deleted_at as string | null) ?? null,
    pinned_at: (row.pinned_at as string | null) ?? null,
    delivered_at: (row.delivered_at as string | null) ?? null,
    read_at: (row.read_at as string | null) ?? null,
    expires_at: (row.expires_at as string | null) ?? null,
    created_at: String(row.created_at),
  };
}

export async function hydrateMessageMediaUrls(messages: Message[]): Promise<Message[]> {
  const paths = messages
    .map((m) => m.media?.storage_path)
    .filter((p): p is string => Boolean(p));
  if (paths.length === 0) return messages;
  const urlMap = await getSignedMediaUrls(paths);
  return messages.map((m) => {
    if (m.media?.storage_path && urlMap[m.media.storage_path]) {
      return {
        ...m,
        media: { ...m.media, url: urlMap[m.media.storage_path], isObjectUrl: false },
      };
    }
    return m;
  });
}

export async function hydrateSingleMessageMedia(msg: Message): Promise<Message> {
  if (!msg.media?.storage_path) return msg;
  const signed = await getSignedMediaUrl(msg.media.storage_path);
  if (!signed) return msg;
  return {
    ...msg,
    media: { ...msg.media, url: signed, isObjectUrl: false },
  };
}

let cachedAuthUid: string | null = null;
let cachedAuthAt = 0;

async function getAuthenticatedUserId(): Promise<string | null> {
  if (!supabase) return null;
  if (cachedAuthUid && Date.now() - cachedAuthAt < 2000) return cachedAuthUid;
  try {
    const { data } = await supabase.auth.getSession();
    cachedAuthUid = data.session?.user?.id ?? null;
    cachedAuthAt = Date.now();
    return cachedAuthUid;
  } catch {
    return null;
  }
}

async function hasAuthenticatedSession(): Promise<boolean> {
  return Boolean(await getAuthenticatedUserId());
}

export async function fetchConversationMessages(
  conversationId: string,
  limit = 40,
  beforeIso?: string
): Promise<Message[]> {
  if (!supabase || !UUID_RE.test(conversationId) || !(await hasAuthenticatedSession())) return [];
  let q = supabase
    .from('messages')
    .select('*, message_reactions(emoji, user_id, created_at)')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (beforeIso) {
    q = q.lt('created_at', beforeIso);
  }

  const { data, error } = await q;
  if (error || !data) return [];

  const mapped = (data as Array<Record<string, unknown>>).reverse().map(mapRowToMessage);
  return hydrateMessageMediaUrls(mapped);
}

export async function sendOutboxMessageToSupabase(
  item: OutboxItem
): Promise<{ ok: boolean; error?: string }> {
  if (!UUID_RE.test(item.conversation_id)) {
    return { ok: true };
  }
  const uid = await getAuthenticatedUserId();
  if (!supabase || !uid) {
    return { ok: false, error: 'Sign in to sync messages with your partner.' };
  }
  const safeSenderId = UUID_RE.test(item.sender_id) && item.sender_id === uid ? item.sender_id : uid;

  const allowedKinds = [
    'text',
    'image',
    'video',
    'voice',
    'file',
    'sticker',
    'gif',
    'love_note',
    'system',
    'poll',
    'whisper',
    'song',
  ];
  const safeKind = allowedKinds.includes(item.kind) ? item.kind : 'text';
  const rowId = UUID_RE.test(item.client_id) ? item.client_id : generateMessageUuid();
  const safeReplyTo = item.reply_to_id && UUID_RE.test(item.reply_to_id) ? item.reply_to_id : null;

  const baseRow = {
    id: rowId,
    conversation_id: item.conversation_id,
    sender_id: safeSenderId,
    client_id: item.client_id,
    kind: safeKind,
    body: item.body,
    reply_to_id: safeReplyTo,
    expires_at: item.expires_at,
    payload: item.payload || {},
  };

  let { error } = await supabase
    .from('messages')
    .upsert(baseRow, { onConflict: 'sender_id,client_id', ignoreDuplicates: true });

  // If reply_to_id references an older/unsynced parent row and FK fails, preserve reply_preview in payload and retry insert
  if (error && safeReplyTo && /reply_to_id|foreign key/i.test(error.message)) {
    const retryRes = await supabase
      .from('messages')
      .upsert({ ...baseRow, reply_to_id: null }, { onConflict: 'sender_id,client_id', ignoreDuplicates: true });
    error = retryRes.error;
  }

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function toggleRemoteReaction(
  messageId: string,
  userId: string,
  emoji: string,
  shouldAdd: boolean
): Promise<boolean> {
  if (!supabase || !UUID_RE.test(messageId) || !UUID_RE.test(userId) || !(await hasAuthenticatedSession())) {
    return false;
  }
  if (shouldAdd) {
    const { error } = await supabase
      .from('message_reactions')
      .upsert({ message_id: messageId, user_id: userId, emoji }, { onConflict: 'message_id,user_id,emoji', ignoreDuplicates: true });
    return !error;
  }
  const { error } = await supabase
    .from('message_reactions')
    .delete()
    .eq('message_id', messageId)
    .eq('user_id', userId)
    .eq('emoji', emoji);
  return !error;
}

export async function invokeMessageInteraction(
  messageId: string,
  action: 'toggle_save' | 'mark_snap_viewed' | 'reveal_whisper' | 'vote_poll',
  data?: Record<string, unknown>
): Promise<Message | null> {
  if (!supabase || !UUID_RE.test(messageId) || !(await hasAuthenticatedSession())) return null;
  const { data: row, error } = await supabase.rpc('update_message_interaction', {
    p_message_id: messageId,
    p_action: action,
    p_data: data ?? {},
  });
  if (error || !row) return null;
  return mapRowToMessage(row as Record<string, unknown>);
}

export async function fetchSharedMemoriesRemote(conversationId: string): Promise<MemoryItem[] | null> {
  if (!supabase || !UUID_RE.test(conversationId) || !(await hasAuthenticatedSession())) return null;
  const { data, error } = await supabase
    .from('shared_memories')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('memory_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error || !data) return null;

  const rows = data as Array<Record<string, unknown>>;
  const paths = rows.map((r) => r.image_path as string | null).filter((p): p is string => Boolean(p));
  const signedMap = await getSignedMediaUrls(paths);

  return rows.map((r) => {
    const path = (r.image_path as string | null) ?? null;
    const resolvedUrl = (path && signedMap[path]) || String(r.image_url || '');
    return {
      id: String(r.id),
      title: String(r.title || 'Shared Memory'),
      date: String(r.memory_date || new Date().toISOString().slice(0, 10)),
      note: String(r.body || ''),
      image_url: resolvedUrl,
      storage_path: path,
      favorite: Boolean(r.is_favorite),
      created_by: String(r.author_id || ''),
    };
  });
}

export async function createSharedMemoryRemote(
  conversationId: string,
  authorId: string,
  mem: MemoryItem
): Promise<{ ok: boolean; error?: string }> {
  const uid = await getAuthenticatedUserId();
  if (!supabase || !UUID_RE.test(conversationId) || !uid) {
    return { ok: false, error: 'Sign in and connect with your partner first.' };
  }
  const safeAuthorId = UUID_RE.test(authorId) && authorId === uid ? authorId : uid;
  const id = UUID_RE.test(mem.id) ? mem.id : generateMessageUuid();
  const baseMemory = {
    id,
    conversation_id: conversationId,
    author_id: safeAuthorId,
    kind: 'memory',
    title: mem.title.slice(0, 120) || 'Saved Photo',
    body: mem.note || null,
    memory_date: mem.date || new Date().toISOString().slice(0, 10),
    is_favorite: Boolean(mem.favorite),
  };
  let { error } = await supabase.from('shared_memories').upsert({
    ...baseMemory,
    image_path: mem.storage_path ?? null,
    image_url: mem.image_url && !mem.image_url.startsWith('blob:') ? mem.image_url : null,
  });
  if (error && /image_path|image_url|column/i.test(error.message)) {
    const fallbackRes = await supabase.from('shared_memories').upsert(baseMemory);
    error = fallbackRes.error;
  }
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function deleteSharedMemoryRemote(memoryId: string): Promise<void> {
  if (!supabase || !UUID_RE.test(memoryId) || !(await hasAuthenticatedSession())) return;
  await supabase.from('shared_memories').delete().eq('id', memoryId);
}

export async function toggleFavoriteMemoryRemote(memoryId: string, favorite: boolean): Promise<void> {
  if (!supabase || !UUID_RE.test(memoryId) || !(await hasAuthenticatedSession())) return;
  await supabase.from('shared_memories').update({ is_favorite: favorite }).eq('id', memoryId);
}

export async function editRemoteMessage(clientOrId: string, body: string): Promise<void> {
  if (!supabase || !UUID_RE.test(clientOrId) || !(await hasAuthenticatedSession())) return;
  await supabase
    .from('messages')
    .update({ body, edited_at: new Date().toISOString() })
    .or(`id.eq.${clientOrId},client_id.eq.${clientOrId}`);
}

export async function deleteRemoteMessage(clientOrId: string): Promise<void> {
  if (!supabase || !UUID_RE.test(clientOrId) || !(await hasAuthenticatedSession())) return;
  await supabase
    .from('messages')
    .update({ deleted_at: new Date().toISOString(), body: null })
    .or(`id.eq.${clientOrId},client_id.eq.${clientOrId}`);
}

export async function markConversationDeliveredRpc(
  conversationId: string,
  upToIso?: string
): Promise<void> {
  if (!supabase || !UUID_RE.test(conversationId) || !(await hasAuthenticatedSession())) return;
  await supabase.rpc('mark_delivered', {
    cid: conversationId,
    up_to: upToIso ?? new Date().toISOString(),
  });
}

export async function markConversationReadRpc(
  conversationId: string,
  upToIso?: string
): Promise<void> {
  if (!supabase || !UUID_RE.test(conversationId) || !(await hasAuthenticatedSession())) return;
  await supabase.rpc('mark_read', {
    cid: conversationId,
    up_to: upToIso ?? new Date().toISOString(),
  });
}

export async function toggleMessagePinRpc(messageId: string): Promise<string | null> {
  if (!supabase || !UUID_RE.test(messageId) || !(await hasAuthenticatedSession())) return null;
  const { data } = await supabase.rpc('toggle_message_pin', { mid: messageId });
  return (data as string | null) ?? null;
}

export async function searchMessagesRpc(
  conversationId: string,
  query: string,
  limit = 30
): Promise<Message[]> {
  if (!supabase || !UUID_RE.test(conversationId) || !query.trim() || !(await hasAuthenticatedSession())) return [];
  const { data, error } = await supabase.rpc('search_messages', {
    search_query: query.trim(),
    lim: limit,
  });
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>)
    .filter((row) => String(row.conversation_id) === conversationId)
    .map(mapRowToMessage);
}

export function subscribeToConversation(
  conversationId: string,
  onInsertOrUpdate: (msg: Message) => void
): () => void {
  if (!supabase || !UUID_RE.test(conversationId)) return () => {};
  const ch = supabase
    .channel(`conv:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (!row?.id) return;
        void hydrateSingleMessageMedia(mapRowToMessage(row)).then(onInsertOrUpdate);
      }
    )
    .subscribe();

  return () => {
    if (supabase) void supabase.removeChannel(ch);
  };
}
