/**
 * Pure 6-digit App PIN cryptography, lockout curve, and auto-lock helpers.
 * Spec (AGENTS.md §5):
 * - 6-digit PIN
 * - PBKDF2-SHA256, 210,000 iterations, 16-byte random salt
 * - Auto-lock after 30 s in background (configurable up to 15 m)
 * - After 5 wrong attempts: 30 s delay, doubling per failure (capped at 15 m)
 * - Wipe & force sign-out at 10 wrong attempts
 */

export const PIN_LENGTH = 6;
export const PIN_ITERATIONS = 210_000;
export const PIN_SALT_BYTES = 16;
export const PIN_AUTO_LOCK_MS = 30_000;
export const PIN_LOCKOUT_THRESHOLD = 5;
export const PIN_WIPE_THRESHOLD = 10;
export const PIN_LOCKOUT_BASE_MS = 30_000;
export const PIN_LOCKOUT_MAX_MS = 900_000;

export type PinUnlockResult = 'ok' | 'bad' | 'wait' | 'wiped';

export function normalizePinInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, PIN_LENGTH);
}

export function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function bytesToBase64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < view.length; i += 1) {
    binary += String.fromCharCode(view[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function generatePinSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(PIN_SALT_BYTES));
}

export async function derivePinHash(
  pin: string,
  salt: Uint8Array,
  iterations = PIN_ITERATIONS
): Promise<string> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be 6 digits');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin) as BufferSource,
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt as BufferSource,
      iterations,
    },
    key,
    256
  );
  return bytesToBase64(bits);
}

export async function verifyPinHash(
  pin: string,
  saltB64: string,
  expectedHashB64: string
): Promise<boolean> {
  if (!isValidPin(pin) || !saltB64 || !expectedHashB64) return false;
  const candidate = await derivePinHash(pin, base64ToBytes(saltB64));
  return candidate === expectedHashB64;
}

export function shouldWipePinState(fails: number): boolean {
  return fails >= PIN_WIPE_THRESHOLD;
}

export function computeLockoutDelayMs(fails: number): number {
  if (fails < PIN_LOCKOUT_THRESHOLD) return 0;
  const exponent = fails - PIN_LOCKOUT_THRESHOLD;
  return Math.min(PIN_LOCKOUT_MAX_MS, PIN_LOCKOUT_BASE_MS * 2 ** exponent);
}

export function computeLockoutUntilMs(fails: number, nowMs = Date.now()): number {
  const delay = computeLockoutDelayMs(fails);
  return delay > 0 ? nowMs + delay : 0;
}

export function isPinLockedOut(untilMs: number, nowMs = Date.now()): boolean {
  return untilMs > 0 && nowMs < untilMs;
}

export function remainingLockoutSeconds(untilMs: number, nowMs = Date.now()): number {
  if (!isPinLockedOut(untilMs, nowMs)) return 0;
  return Math.ceil((untilMs - nowMs) / 1000);
}

export function shouldAutoLock(
  lastActiveAtMs: number | null,
  timeoutMs = PIN_AUTO_LOCK_MS,
  nowMs = Date.now()
): boolean {
  if (lastActiveAtMs === null || lastActiveAtMs <= 0) return false;
  return nowMs - lastActiveAtMs >= Math.max(0, timeoutMs);
}

export function evaluatePinAttempt(
  state: { fails: number; until: number },
  matched: boolean,
  nowMs = Date.now()
): { result: PinUnlockResult; nextFails: number; nextUntil: number } {
  if (isPinLockedOut(state.until, nowMs)) {
    return { result: 'wait', nextFails: state.fails, nextUntil: state.until };
  }
  if (matched) {
    return { result: 'ok', nextFails: 0, nextUntil: 0 };
  }
  const nextFails = state.fails + 1;
  if (shouldWipePinState(nextFails)) {
    return { result: 'wiped', nextFails, nextUntil: 0 };
  }
  return {
    result: 'bad',
    nextFails,
    nextUntil: computeLockoutUntilMs(nextFails, nowMs),
  };
}
