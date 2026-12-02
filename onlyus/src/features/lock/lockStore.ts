import { create } from 'zustand';
import { useAuth } from '@/features/auth/authStore';
import {
  PIN_AUTO_LOCK_MS,
  derivePinHash,
  evaluatePinAttempt,
  generatePinSalt,
  isValidPin,
  verifyPinHash,
  bytesToBase64,
  base64ToBytes,
  type PinUnlockResult,
} from '@/lib/pin';

/**
 * App lock = a LOCAL convenience lock (shoulder-surfing / borrowed-phone protection).
 * It is NOT server security: the Supabase session still exists on the device.
 * The PIN is stored as PBKDF2 hash + salt; the biometric option uses a WebAuthn platform
 * authenticator as a local user-presence check (no server-side verification).
 */
const KEY = 'onlyus.lock';

interface Stored { salt: string; hash: string; timeoutMs: number; credId?: string; fails: number; until: number }

const load = (): Stored | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const save = (s: Stored | null) => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY));

export type UnlockResult = PinUnlockResult;

interface LockState {
  enabled: boolean; locked: boolean; timeoutMs: number; biometric: boolean;
  init: () => void; lock: () => void;
  setPin: (pin: string) => Promise<void>;
  removePin: (pin: string) => Promise<boolean>;
  unlockWithPin: (pin: string) => Promise<UnlockResult>;
  setTimeoutMs: (ms: number) => void;
  enableBiometric: () => Promise<boolean>;
  unlockWithBiometric: () => Promise<boolean>;
}

export const useLock = create<LockState>((set, get) => ({
  enabled: false, locked: false, timeoutMs: PIN_AUTO_LOCK_MS, biometric: false,

  init() {
    const s = load();
    set({ enabled: !!s, locked: !!s, timeoutMs: s?.timeoutMs ?? PIN_AUTO_LOCK_MS, biometric: !!s?.credId });
  },
  lock() { if (get().enabled) set({ locked: true }); },

  async setPin(pin) {
    if (!isValidPin(pin)) throw new Error('PIN must be 6 digits');
    const salt = generatePinSalt();
    const hash = await derivePinHash(pin, salt);
    save({ salt: bytesToBase64(salt), hash, timeoutMs: get().timeoutMs, fails: 0, until: 0 });
    set({ enabled: true, locked: false, biometric: false });
  },

  async removePin(pin) {
    const s = load();
    if (!s || !(await verifyPinHash(pin, s.salt, s.hash))) return false;
    save(null); set({ enabled: false, locked: false, biometric: false });
    return true;
  },

  async unlockWithPin(pin) {
    const s = load();
    if (!s) { set({ locked: false }); return 'ok'; }
    const matched = await verifyPinHash(pin, s.salt, s.hash);
    const outcome = evaluatePinAttempt({ fails: s.fails, until: s.until }, matched);
    if (outcome.result === 'wait') return 'wait';
    if (outcome.result === 'ok') {
      save({ ...s, fails: 0, until: 0 });
      set({ locked: false });
      return 'ok';
    }
    if (outcome.result === 'wiped') {
      save(null);
      set({ enabled: false, locked: false, biometric: false });
      await useAuth.getState().signOut();
      return 'wiped';
    }
    save({ ...s, fails: outcome.nextFails, until: outcome.nextUntil });
    return 'bad';
  },

  setTimeoutMs(ms) { const s = load(); if (s) save({ ...s, timeoutMs: ms }); set({ timeoutMs: ms }); },

  async enableBiometric() {
    const s = load();
    if (!s || !window.PublicKeyCredential) return false;
    try {
      const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!ok) return false;
      const cred = (await navigator.credentials.create({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: 'ONLYUS' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'onlyus-local', displayName: 'ONLYUS' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
        timeout: 60_000
      } })) as PublicKeyCredential | null;
      if (!cred) return false;
      save({ ...s, credId: bytesToBase64(cred.rawId) });
      set({ biometric: true });
      return true;
    } catch { return false; }
  },

  async unlockWithBiometric() {
    const s = load();
    if (!s?.credId) return false;
    try {
      const res = await navigator.credentials.get({ publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: base64ToBytes(s.credId) as BufferSource }],
        userVerification: 'required', timeout: 60_000
      } });
      if (res) { set({ locked: false }); return true; }
    } catch { /* cancelled or failed: fall back to PIN */ }
    return false;
  }
}));
