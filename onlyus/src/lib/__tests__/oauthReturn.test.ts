import { describe, expect, it } from 'vitest';
import {
  buildAndroidIntentOAuthUrl,
  buildNativeAppOAuthUrl,
  hasOAuthCallbackParams,
  isAndroidUserAgent,
} from '@/lib/oauthReturn';

describe('oauth native app return helpers', () => {
  it('detects PKCE code and implicit hash tokens cleanly', () => {
    expect(hasOAuthCallbackParams('?code=abc123', '')).toBe(true);
    expect(hasOAuthCallbackParams('', '#access_token=tok&refresh_token=ref')).toBe(true);
    expect(hasOAuthCallbackParams('?join=ONLYUS-AB12CD', '')).toBe(false);
    expect(hasOAuthCallbackParams('', '')).toBe(false);
  });

  it('builds custom scheme and Android intent URLs preserving query and hash', () => {
    expect(buildNativeAppOAuthUrl('?code=xyz', '#state=1')).toBe(
      'com.onlyus.app://login-callback?code=xyz#state=1'
    );
    expect(buildAndroidIntentOAuthUrl('?code=xyz', '')).toBe(
      'intent://login-callback?code=xyz#Intent;scheme=com.onlyus.app;package=com.onlyus.app;end'
    );
    expect(isAndroidUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe(true);
    expect(isAndroidUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);
  });
});
