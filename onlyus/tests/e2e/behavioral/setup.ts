import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, vi } from 'vitest';

// Ensure React 18 act() environment flag is enabled in jsdom
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// Controllable Capacitor Mock State
// ---------------------------------------------------------------------------
let mockPlatform: 'web' | 'android' = 'web';
const preferencesStore = new Map<string, string>();
const pushListeners = new Map<string, Array<(payload: unknown) => void>>();
export const hapticsCalls: Array<{ method: string; args: unknown }> = [];
export const registerCalls: number[] = [];

export function setMockPlatform(platform: 'web' | 'android') {
  mockPlatform = platform;
}

export function getPreferencesStore() {
  return preferencesStore;
}

export function emitPushEvent(eventName: string, payload: unknown) {
  const list = pushListeners.get(eventName) ?? [];
  for (const cb of list) cb(payload);
}

// ---------------------------------------------------------------------------
// Controllable matchMedia Mock
// ---------------------------------------------------------------------------
let currentPrefersDark = true;
const mediaListeners = new Set<(e: MediaQueryListEvent) => void>();

export function setMatchMediaDark(prefersDark: boolean) {
  currentPrefersDark = prefersDark;
  const event = {
    matches: prefersDark,
    media: '(prefers-color-scheme: dark)',
  } as MediaQueryListEvent;
  for (const listener of Array.from(mediaListeners)) {
    listener(event);
  }
}

function installMatchMedia() {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('dark') ? currentPrefersDark : !currentPrefersDark,
      media: query,
      onchange: null,
      addListener: (cb: (e: MediaQueryListEvent) => void) => mediaListeners.add(cb),
      removeListener: (cb: (e: MediaQueryListEvent) => void) => mediaListeners.delete(cb),
      addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => mediaListeners.add(cb),
      removeEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => mediaListeners.delete(cb),
      dispatchEvent: () => true,
    }),
  });
}

installMatchMedia();

// ---------------------------------------------------------------------------
// jsdom Missing DOM API Polyfills (scrollIntoView, ResizeObserver, IntersectionObserver)
// ---------------------------------------------------------------------------
function installDomPolyfills() {
  if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
  }
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class IntersectionObserver {
      readonly root: Element | Document | null = null;
      readonly rootMargin = '';
      readonly thresholds: ReadonlyArray<number> = [];
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    };
  }
}

installDomPolyfills();

// ---------------------------------------------------------------------------
// Capacitor Plugin Mocks
// ---------------------------------------------------------------------------
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockPlatform !== 'web',
    getPlatform: () => mockPlatform,
  },
}));

vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  NotificationType: { Success: 'SUCCESS', Warning: 'WARNING', Error: 'ERROR' },
  Haptics: {
    impact: vi.fn(async (args: unknown) => {
      hapticsCalls.push({ method: 'impact', args });
    }),
    notification: vi.fn(async (args: unknown) => {
      hapticsCalls.push({ method: 'notification', args });
    }),
    vibrate: vi.fn(async () => {}),
  },
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({
      value: preferencesStore.get(key) ?? null,
    })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      preferencesStore.set(key, value);
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      preferencesStore.delete(key);
    }),
    clear: vi.fn(async () => {
      preferencesStore.clear();
    }),
  },
}));

vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    checkPermissions: vi.fn(async () => ({ receive: 'granted' })),
    requestPermissions: vi.fn(async () => ({ receive: 'granted' })),
    register: vi.fn(async () => {
      registerCalls.push(Date.now());
    }),
    addListener: vi.fn(async (eventName: string, cb: (payload: unknown) => void) => {
      const existing = pushListeners.get(eventName) ?? [];
      existing.push(cb);
      pushListeners.set(eventName, existing);
      return {
        remove: async () => {
          const list = pushListeners.get(eventName) ?? [];
          pushListeners.set(
            eventName,
            list.filter((item) => item !== cb)
          );
        },
      };
    }),
    removeAllListeners: vi.fn(async () => {
      pushListeners.clear();
    }),
  },
}));

vi.mock('@capacitor/network', () => ({
  Network: {
    getStatus: vi.fn(async () => ({ connected: navigator.onLine, connectionType: 'wifi' })),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
  },
}));

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async () => ({ remove: async () => {} })),
    minimizeApp: vi.fn(async () => {}),
  },
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    checkPermissions: vi.fn(async () => ({ display: 'granted' })),
    createChannel: vi.fn(async () => {}),
    schedule: vi.fn(async () => {}),
    cancel: vi.fn(async () => {}),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
  },
}));

// ---------------------------------------------------------------------------
// DOM Rendering Helper (React 18 createRoot + act)
// ---------------------------------------------------------------------------
const mountedRoots: Array<{ root: Root; container: HTMLElement }> = [];

export async function renderIntoDom(element: React.ReactElement): Promise<{
  container: HTMLElement;
  unmount: () => Promise<void>;
}> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  mountedRoots.push({ root, container });
  return {
    container,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

// ---------------------------------------------------------------------------
// Per-Test Clean State Isolation
// ---------------------------------------------------------------------------
beforeEach(() => {
  mockPlatform = 'web';
  currentPrefersDark = true;
  mediaListeners.clear();
  installMatchMedia();
  installDomPolyfills();
  preferencesStore.clear();
  pushListeners.clear();
  hapticsCalls.length = 0;
  registerCalls.length = 0;
  localStorage.clear();
  localStorage.removeItem('onlyus.v4');
  document.documentElement.setAttribute('data-theme', 'dark');
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    writable: true,
    value: true,
  });
});

afterEach(async () => {
  while (mountedRoots.length > 0) {
    const entry = mountedRoots.pop()!;
    await act(async () => {
      entry.root.unmount();
    });
    entry.container.remove();
  }
});
