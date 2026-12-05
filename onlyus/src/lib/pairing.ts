/**
 * Pure couple-pairing code generation, validation, 15-minute expiry,
 * 5-attempt lockout helpers, URL/QR extraction, and deep-link parsing.
 */

export const PUBLIC_APP_ORIGIN = 'https://onlyus-nu.vercel.app';
export const INVITE_TTL_MS = 15 * 60 * 1000;
export const MAX_INVITE_ATTEMPTS = 5;
const PENDING_JOIN_KEY = 'onlyus.pendingJoinCode';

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

export function resolvePublicAppOrigin(windowOrigin?: string, isNative = false): string {
  if (isNative || !windowOrigin || !windowOrigin.startsWith('http')) {
    return PUBLIC_APP_ORIGIN;
  }
  try {
    const u = new URL(windowOrigin);
    if (
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1' ||
      u.hostname === '10.0.2.2' ||
      u.hostname.endsWith('.local')
    ) {
      return PUBLIC_APP_ORIGIN;
    }
    return u.origin.replace(/\/+$/, '');
  } catch {
    return PUBLIC_APP_ORIGIN;
  }
}

export function buildPairShareUrl(code: string, origin = PUBLIC_APP_ORIGIN): string {
  const normalized = normalizePairCode(code);
  const cleanOrigin = resolvePublicAppOrigin(origin, false);
  return `${cleanOrigin}/?join=${encodeURIComponent(normalized)}`;
}

export function buildPairInviteMessage(code: string, shareUrl: string, senderName?: string): string {
  const normalized = normalizePairCode(code);
  const who = senderName?.trim() ? `${senderName.trim()} invited you` : 'Join me';
  return `${who} to our private ONLYUS space 💖\n\nTap to connect: ${shareUrl}\nOr enter code: ${normalized}`;
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function savePendingJoinCode(raw: string): string | null {
  const code = extractPairCodeFromInput(raw);
  if (!code || typeof localStorage === 'undefined') return code;
  try {
    localStorage.setItem(PENDING_JOIN_KEY, code);
  } catch {
    // ignore storage limits
  }
  return code;
}

export function peekPendingJoinCode(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_JOIN_KEY);
    if (!raw) return null;
    const code = extractPairCodeFromInput(raw);
    return code;
  } catch {
    return null;
  }
}

export function consumePendingJoinCode(): string | null {
  const code = peekPendingJoinCode();
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(PENDING_JOIN_KEY);
    } catch {
      // ignore
    }
  }
  return code;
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
