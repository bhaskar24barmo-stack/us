import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COPY } from '@/copy';
import {
  ACCENT_PALETTE,
  Button,
  Card,
  DEFAULT_ACCENT_COLOR,
  DESIGN_VERSION,
  EmptyState,
  Input,
  ScreenHeader,
  Sheet,
  Skeleton,
  applyThemeToDocument,
  resolveThemeMode,
} from '@/design-system';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function mockMatchMedia(prefersLight: boolean, prefersDark = !prefersLight) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches:
        query === '(prefers-color-scheme: light)'
          ? prefersLight
          : query === '(prefers-color-scheme: dark)'
          ? prefersDark
          : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('Design System & Theme Parity', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    document.documentElement.removeAttribute('data-theme');
    document.head.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('resolves dark, cream, light, and auto theme modes safely', () => {
    expect(resolveThemeMode('dark')).toBe('dark');
    expect(resolveThemeMode('cream')).toBe('cream');
    expect(resolveThemeMode('light')).toBe('cream');
    expect(resolveThemeMode('rose')).toBe('rose');
    expect(resolveThemeMode('ocean')).toBe('ocean');
    expect(resolveThemeMode('emerald')).toBe('emerald');
    expect(resolveThemeMode(undefined)).toBe('dark');

    mockMatchMedia(true, false);
    expect(resolveThemeMode('auto')).toBe('cream');

    mockMatchMedia(false, true);
    expect(resolveThemeMode('auto')).toBe('dark');
  });

  it('applies resolved theme and theme-color meta tag to document', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    meta.setAttribute('content', '#0b0614');
    document.head.appendChild(meta);

    mockMatchMedia(true, false);
    const resolvedCream = applyThemeToDocument('auto');
    expect(resolvedCream).toBe('cream');
    expect(document.documentElement.getAttribute('data-theme')).toBe('cream');
    expect(meta.getAttribute('content')).toBe('#faf6f0');

    const resolvedDark = applyThemeToDocument('dark', 'ocean-blue');
    expect(resolvedDark).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-chat-theme')).toBe('ocean-blue');
    expect(meta.getAttribute('content')).toBe('#0b0614');
    expect(DESIGN_VERSION).toBe('2.0.0');
  });

  it('renders Button, Card, ScreenHeader, EmptyState, Skeleton, Sheet, and Input in jsdom', () => {
    const onAction = vi.fn();
    const onClose = vi.fn();

    act(() => {
      root.render(
        <div>
          <ScreenHeader title="Home" />
          <Card variant="glass">
            <Input label="Pin" placeholder="Choose 6-digit PIN" error="Required" />
            <Button variant="secondary" haptic={false} onClick={onAction}>
              Save
            </Button>
            <Button variant="danger" loading haptic={false}>
              Delete
            </Button>
          </Card>
          <EmptyState
            title="Nothing here"
            description="Start adding moments"
            actionLabel="Add"
            onAction={onAction}
          />
          <Skeleton className="h-6 w-24" />
          <Sheet open onClose={onClose} title="Options">
            <p>Sheet content</p>
          </Sheet>
        </div>
      );
    });

    expect(container.textContent).toContain('Pin');
    expect(container.textContent).toContain('Required');
    expect(container.textContent).toContain('Please wait...');
    expect(container.textContent).toContain('Nothing here');
    expect(container.textContent).toContain('Options');
    expect(container.textContent).toContain('Sheet content');

    const addButton = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Add'
    );
    expect(addButton).toBeDefined();
    act(() => {
      addButton?.click();
    });
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('exposes accurate 6-digit PIN and outbox microcopy in COPY', () => {
    expect(COPY.more.securityDesc).toContain('6-digit PIN');
    expect(COPY.more.securityDesc).not.toContain('4-digit');
    expect(COPY.outbox.queued).toBe('Queued offline');
    expect(COPY.outbox.sending).toBe('Sending...');
    expect(COPY.outbox.sent).toBe('Sent');
    expect(COPY.outbox.failed.toLowerCase()).toBe('failed, tap to retry');
  });

  it('enforces token purity (zero #hex in src/features), no hardcoded default pair code, and v2.0.0 docs sync', () => {
    const appRoot = path.resolve(__dirname, '../../..');
    const srcRoot = path.join(appRoot, 'src');
    const featuresRoot = path.join(srcRoot, 'features');

    expect(ACCENT_PALETTE.length).toBeGreaterThan(0);
    expect(ACCENT_PALETTE).toContain(DEFAULT_ACCENT_COLOR);

    const agentsMd = fs.readFileSync(path.join(appRoot, 'AGENTS.md'), 'utf8');
    const changelogMd = fs.readFileSync(path.join(appRoot, 'design', 'CHANGELOG.md'), 'utf8');
    expect(agentsMd.length).toBeGreaterThan(0);
    expect(changelogMd).toContain(`v${DESIGN_VERSION}`);

    const collectFiles = (dir: string, exts: string[]): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...collectFiles(fullPath, exts));
        } else if (exts.some((ext) => entry.name.endsWith(ext))) {
          files.push(fullPath);
        }
      }
      return files;
    };

    const hexMatches: string[] = [];
    for (const file of collectFiles(featuresRoot, ['.ts', '.tsx', '.css'])) {
      const content = fs.readFileSync(file, 'utf8');
      const found = content.match(/#[0-9a-fA-F]{3,8}\b/g);
      if (found) hexMatches.push(`${path.relative(appRoot, file)}: ${found.join(', ')}`);
    }
    expect(hexMatches).toEqual([]);

    const defaultPairMatches: string[] = [];
    for (const file of collectFiles(srcRoot, ['.ts', '.tsx'])) {
      if (file.includes('designSystem.test.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('ONLYUS-849210')) {
        defaultPairMatches.push(path.relative(appRoot, file));
      }
    }
    expect(defaultPairMatches).toEqual([]);
  });
});
