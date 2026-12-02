import { supabase } from '@/lib/supabase';

const LOCAL_STORAGE_PREFIX = 'onlyus.';
const CHAT_OUTBOX_DB = 'onlyus-chat-db';

export async function clearLocalAccountStorage(): Promise<void> {
  if (typeof localStorage !== 'undefined') {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(LOCAL_STORAGE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  }

  if (typeof indexedDB !== 'undefined') {
    await new Promise<void>((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(CHAT_OUTBOX_DB);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export async function deleteMyAccountAndLocalData(): Promise<{ ok: boolean; error?: string }> {
  if (supabase) {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      const { error } = await supabase.functions.invoke('delete-account', {
        method: 'POST',
      });
      if (error) {
        return { ok: false, error: error.message || 'Could not delete account right now' };
      }
    }
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }

  await clearLocalAccountStorage();
  return { ok: true };
}
