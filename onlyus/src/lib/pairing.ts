/**
 * Pure couple-pairing code generation, validation, 15-minute expiry,
 * 5-attempt lockout helpers, URL/QR extraction, and deep-link parsing.
 */

export const INVITE_TTL_MS = 15 * 60 * 1000;
export const MAX_INVITE_ATTEMPTS = 5;

const CODE_REGEX = /^(?:ONLYUS-)?([A-Z0-9]{6})$/;

export function normalizePairCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  const m = CODE_REGEX.exec(cleaned);
  return m ? `ONLYUS-${m[1]}` : cleaned;
}

export function isValidPairCode(raw: string): boolean {
  return CODE_REGEX.test(raw.trim().toUpperCase().replace(/\s+/g, ''));
}

/**
 * Extracts and normalizes an ONLYUS pairing code from direct text input,
 * `onlyus://join?c=...` deep links, or `https://.../?join=...` QR URLs.
 */
export function extractPairCodeFromInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (isValidPairCode(trimmed)) {
    return normalizePairCode(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    const candidate =
      parsed.searchParams.get('join') ??
      parsed.searchParams.get('c') ??
      parsed.searchParams.get('code') ??
      '';
    if (candidate && isValidPairCode(candidate)) {
      return normalizePairCode(candidate);
    }
  } catch {
    // Fallback regex extraction from arbitrary shared text
  }

  const embedded = /(?:ONLYUS-)([A-Z0-9]{6})/i.exec(trimmed);
  if (embedded) {
    return `ONLYUS-${embedded[1].toUpperCase()}`;
  }
  return null;
}

export function buildPairShareUrl(code: string, origin = 'https://onlyus-nu.vercel.app'): string {
  const normalized = normalizePairCode(code);
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?join=${encodeURIComponent(normalized)}`;
}

export function createInviteExpiry(nowMs: number = Date.now(), ttlMs: number = INVITE_TTL_MS): string {
  return new Date(nowMs + ttlMs).toISOString();
}

export function isInviteExpired(expiresAtIso: string, nowMs: number = Date.now()): boolean {
  const t = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(t)) return true;
  return nowMs >= t;
}

export function canAttemptPairJoin(attempts: number, usedAt?: string | null): boolean {
  if (usedAt) return false;
  return attempts < MAX_INVITE_ATTEMPTS;
}

export interface ParsedDeepLink {
  route: '/chats' | '/us' | null;
  pairCode?: string;
}

export function parseOnlyUsDeepLink(url: string): ParsedDeepLink {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'onlyus:') {
      if (parsed.hostname === 'chat' || parsed.pathname === '/chat') {
        return { route: '/chats' };
      }
      if (parsed.hostname === 'join' || parsed.pathname === '/join') {
        const rawCode = parsed.searchParams.get('c') ?? '';
        const normalized = normalizePairCode(rawCode);
        return {
          route: '/us',
          pairCode: isValidPairCode(normalized) ? normalized : undefined,
        };
      }
      return { route: null };
    }

    const joinCode = parsed.searchParams.get('join') ?? parsed.searchParams.get('code') ?? '';
    if (joinCode) {
      const normalized = normalizePairCode(joinCode);
      if (isValidPairCode(normalized)) {
        return { route: '/us', pairCode: normalized };
      }
    }
    return { route: null };
  } catch {
    return { route: null };
  }
}
