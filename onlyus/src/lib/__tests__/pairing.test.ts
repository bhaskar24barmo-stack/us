import { describe, expect, it } from 'vitest';
import {
  MAX_INVITE_ATTEMPTS,
  canAttemptPairJoin,
  createInviteExpiry,
  isInviteExpired,
  isValidPairCode,
  normalizePairCode,
  parseOnlyUsDeepLink,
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
});
