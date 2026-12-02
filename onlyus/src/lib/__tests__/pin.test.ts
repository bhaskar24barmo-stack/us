import { describe, expect, it } from 'vitest';
import {
  PIN_AUTO_LOCK_MS,
  PIN_LENGTH,
  PIN_SALT_BYTES,
  bytesToBase64,
  computeLockoutDelayMs,
  derivePinHash,
  evaluatePinAttempt,
  generatePinSalt,
  isPinLockedOut,
  isValidPin,
  normalizePinInput,
  remainingLockoutSeconds,
  shouldAutoLock,
  verifyPinHash,
} from '@/lib/pin';

describe('pin helpers', () => {
  it('validates and normalizes strictly 6-digit PINs', () => {
    expect(PIN_LENGTH).toBe(6);
    expect(normalizePinInput('12a3-4b5678')).toBe('123456');
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12345a')).toBe(false);
  });

  it('derives and verifies PBKDF2-SHA256 PIN hashes with 16-byte salts', async () => {
    const salt = generatePinSalt();
    expect(salt.byteLength).toBe(PIN_SALT_BYTES);
    const saltB64 = bytesToBase64(salt);
    const hash = await derivePinHash('246810', salt, 1_000);

    // Explicit matching verification via derivePinHash + base64 comparison
    const sameHash = await derivePinHash('246810', salt, 1_000);
    const wrongHash = await derivePinHash('999999', salt, 1_000);
    expect(sameHash).toBe(hash);
    expect(wrongHash).not.toBe(hash);

    // Default iteration round-trip on verifyPinHash
    const fullHash = await derivePinHash('135790', salt);
    await expect(verifyPinHash('135790', saltB64, fullHash)).resolves.toBe(true);
    await expect(verifyPinHash('000000', saltB64, fullHash)).resolves.toBe(false);
  });

  it('enforces exponential lockout starting at 5 wrong attempts and wipes at 10', () => {
    expect(computeLockoutDelayMs(1)).toBe(0);
    expect(computeLockoutDelayMs(4)).toBe(0);
    expect(computeLockoutDelayMs(5)).toBe(30_000);
    expect(computeLockoutDelayMs(6)).toBe(60_000);
    expect(computeLockoutDelayMs(7)).toBe(120_000);
    expect(computeLockoutDelayMs(9)).toBe(480_000);

    const now = 1_000_000;
    const fourth = evaluatePinAttempt({ fails: 3, until: 0 }, false, now);
    expect(fourth).toEqual({ result: 'bad', nextFails: 4, nextUntil: 0 });

    const fifth = evaluatePinAttempt({ fails: 4, until: 0 }, false, now);
    expect(fifth.result).toBe('bad');
    expect(fifth.nextFails).toBe(5);
    expect(fifth.nextUntil).toBe(now + 30_000);
    expect(isPinLockedOut(fifth.nextUntil, now + 10_000)).toBe(true);
    expect(remainingLockoutSeconds(fifth.nextUntil, now + 10_000)).toBe(20);

    const blocked = evaluatePinAttempt({ fails: 5, until: fifth.nextUntil }, true, now + 5_000);
    expect(blocked.result).toBe('wait');

    const recovered = evaluatePinAttempt({ fails: 5, until: fifth.nextUntil }, true, now + 31_000);
    expect(recovered).toEqual({ result: 'ok', nextFails: 0, nextUntil: 0 });

    const wiped = evaluatePinAttempt({ fails: 9, until: 0 }, false, now + 100_000);
    expect(wiped).toEqual({ result: 'wiped', nextFails: 10, nextUntil: 0 });
  });

  it('checks 30s background auto-lock threshold cleanly', () => {
    const t0 = 500_000;
    expect(shouldAutoLock(null, PIN_AUTO_LOCK_MS, t0 + 60_000)).toBe(false);
    expect(shouldAutoLock(t0, PIN_AUTO_LOCK_MS, t0 + 29_999)).toBe(false);
    expect(shouldAutoLock(t0, PIN_AUTO_LOCK_MS, t0 + 30_000)).toBe(true);
  });
});
