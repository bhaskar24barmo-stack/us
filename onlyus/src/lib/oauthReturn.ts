/**
 * Pure Google OAuth native-return URL detection and Intent URI builders.
 * Ensures mobile APK OAuth callbacks never stay trapped in Chrome Custom Tabs
 * even if Supabase falls back to the web Site URL.
 */

export function hasOAuthCallbackParams(search: string, hash: string): boolean {
  const s = search.startsWith('?') ? search.slice(1) : search;
  const h = hash.startsWith('#') ? hash.slice(1) : hash;
  const sp = new URLSearchParams(s);
  const hp = new URLSearchParams(h);
  return Boolean(
    sp.get('code') ||
      hp.get('access_token') ||
      hp.get('refresh_token') ||
      sp.get('error_description') ||
      hp.get('error_description')
  );
}

export function buildNativeAppOAuthUrl(search: string, hash: string): string {
  return `com.onlyus.app://login-callback${search || ''}${hash || ''}`;
}

export function buildAndroidIntentOAuthUrl(search: string, hash: string): string {
  return `intent://login-callback${search || ''}${hash || ''}#Intent;scheme=com.onlyus.app;package=com.onlyus.app;end`;
}

export function isAndroidUserAgent(ua: string): boolean {
  return /Android/i.test(ua);
}
