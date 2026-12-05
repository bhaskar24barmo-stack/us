import { describe, expect, it } from 'vitest';
import {
  MAX_INVITE_ATTEMPTS,
  PUBLIC_APP_ORIGIN,
  buildPairInviteMessage,
  buildPairShareUrl,
  buildWhatsAppShareUrl,
  canAttemptPairJoin,
  consumePendingJoinCode,
  createInviteExpiry,
  isInviteExpired,
  isValidPairCode,
  normalizePairCode,
  parseOnlyUsDeepLink,
  peekPendingJoinCode,
  resolvePublicAppOrigin,
  savePendingJoinCode,
} from '@/lib/pairing';

describe('Couple pairing logic & deep links', () => {
  it('normalizes and validates 6-char pair codes', () => {
    expect(normalizePairCode('ab12cd')).toBe('ONLYUS-AB12CD');
    expect(normalizePairCode(' onlyus-xy98zq ')).toBe('ONLYUS-XY98ZQ');
    expect(isValidPairCode('AB12CD')).toBe(true);
    expect(isValidPairCode('ONLYUS-XY98ZQ')).toBe(true);
    expect(isValidPairCode('BAD')).toBe(false);
  });

  it('enforces 15-minute expiry and 5-attempt cap', () => {
    const now = Date.UTC(2026, 11, 2, 0, 0, 0);
    const exp = createInviteExpiry(now);
    expect(isInviteExpired(exp, now + 10 * 60_000)).toBe(false);
    expect(isInviteExpired(exp, now + 15 * 60_000)).toBe(true);

    expect(canAttemptPairJoin(0, null)).toBe(true);
    expect(canAttemptPairJoin(MAX_INVITE_ATTEMPTS - 1, null)).toBe(true);
    expect(canAttemptPairJoin(MAX_INVITE_ATTEMPTS, null)).toBe(false);
    expect(canAttemptPairJoin(1, '2026-12-02T00:05:00Z')).toBe(false);
  });

  it('parses onlyus://join?c= and onlyus://chat deep links', () => {
    expect(parseOnlyUsDeepLink('onlyus://join?c=ab12cd')).toEqual({
      route: '/us',
      pairCode: 'ONLYUS-AB12CD',
    });
    expect(parseOnlyUsDeepLink('onlyus://chat')).toEqual({ route: '/chats' });
    expect(parseOnlyUsDeepLink('https://example.com')).toEqual({ route: null });
  });

  it('never leaks localhost/capacitor origins in share links and builds WhatsApp invite URLs', () => {
    expect(resolvePublicAppOrigin('https://localhost', false)).toBe(PUBLIC_APP_ORIGIN);
    expect(resolvePublicAppOrigin('capacitor://localhost', true)).toBe(PUBLIC_APP_ORIGIN);
    expect(resolvePublicAppOrigin('https://onlyus-nu.vercel.app', true)).toBe(PUBLIC_APP_ORIGIN);
    expect(resolvePublicAppOrigin('https://onlyus-nu.vercel.app', false)).toBe('https://onlyus-nu.vercel.app');

    const shareUrl = buildPairShareUrl('ab12cd', 'https://localhost');
    expect(shareUrl).toBe('https://onlyus-nu.vercel.app/?join=ONLYUS-AB12CD');

    const msg = buildPairInviteMessage('ab12cd', shareUrl, 'Bhaskar');
    expect(msg).toContain('Bhaskar invited you');
    expect(msg).toContain(shareUrl);
    expect(buildWhatsAppShareUrl(msg)).toContain('https://wa.me/?text=');

    expect(savePendingJoinCode('https://onlyus-nu.vercel.app/?join=xy98zq')).toBe('ONLYUS-XY98ZQ');
    expect(peekPendingJoinCode()).toBe('ONLYUS-XY98ZQ');
    expect(consumePendingJoinCode()).toBe('ONLYUS-XY98ZQ');
    expect(peekPendingJoinCode()).toBeNull();
  });
});
