import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DESIGN_VERSION } from '@/design-system/tokens';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function parseCssColor(value: string, backdrop?: { r: number; g: number; b: number }) {
  const trimmed = value.trim();
  if (trimmed.startsWith('#')) {
    return hexToRgb(trimmed);
  }
  const match = trimmed.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (!match) {
    throw new Error(`Unsupported color token: ${value}`);
  }
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = match[4] !== undefined ? Number(match[4]) : 1;
  if (a >= 1 || !backdrop) return { r, g, b };
  return {
    r: Math.round(r * a + backdrop.r * (1 - a)),
    g: Math.round(g * a + backdrop.g * (1 - a)),
    b: Math.round(b * a + backdrop.b * (1 - a)),
  };
}

function contrastRatio(fg: { r: number; g: number; b: number }, bg: { r: number; g: number; b: number }): number {
  const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
    const [lr, lg, lb] = [r, g, b].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  };
  const l1 = Math.max(lum(fg), lum(bg));
  const l2 = Math.min(lum(fg), lum(bg));
  return (l1 + 0.05) / (l2 + 0.05);
}

describe('Design System v2.0.0 alignment, contrast, and security hygiene', () => {
  const appRoot = path.resolve(__dirname, '../../..');
  const cssText = fs.readFileSync(path.join(appRoot, 'src', 'styles', 'index.css'), 'utf8');

  it('keeps DESIGN_VERSION = 2.0.0 synced across tokens.ts, styles/index.css, and CHANGELOG.md', () => {
    const changelog = fs.readFileSync(path.join(appRoot, 'design', 'CHANGELOG.md'), 'utf8');
    expect(DESIGN_VERSION).toBe('2.0.0');
    expect(cssText).toContain(`ONLYUS Design System v${DESIGN_VERSION}`);
    expect(changelog).toContain(`v${DESIGN_VERSION}`);
  });

  it('guarantees WCAG AA (>= 4.5:1) contrast for primary and secondary text across all 5 themes', () => {
    const themeSelectors = [
      { name: 'dark', regex: /:root\s*\{([\s\S]*?)\}/ },
      { name: 'cream', regex: /\[data-theme="cream"\][^{]*\{([\s\S]*?)\}/ },
      { name: 'rose', regex: /\[data-theme="rose"\]\s*\{([\s\S]*?)\}/ },
      { name: 'ocean', regex: /\[data-theme="ocean"\]\s*\{([\s\S]*?)\}/ },
      { name: 'emerald', regex: /\[data-theme="emerald"\]\s*\{([\s\S]*?)\}/ },
    ];

    for (const theme of themeSelectors) {
      const block = cssText.match(theme.regex)?.[1] ?? '';
      expect(block.length).toBeGreaterThan(0);

      const canvasRaw = block.match(/--surface-canvas:\s*([^;]+);/)?.[1] ?? '';
      const primaryRaw = block.match(/--text-primary:\s*([^;]+);/)?.[1] ?? '';
      const secondaryRaw = block.match(/--text-secondary:\s*([^;]+);/)?.[1] ?? '';

      const bg = parseCssColor(canvasRaw);
      const fgPrimary = parseCssColor(primaryRaw, bg);
      const fgSecondary = parseCssColor(secondaryRaw, bg);

      expect(contrastRatio(fgPrimary, bg), `${theme.name} --text-primary`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(fgSecondary, bg), `${theme.name} --text-secondary`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('contains zero #hex literals inside design-system TSX components', () => {
    const dsDir = path.join(appRoot, 'src', 'design-system');
    const files = fs.readdirSync(dsDir).filter((f) => f.endsWith('.tsx'));
    const bad = [];
    for (const file of files) {
      const src = fs.readFileSync(path.join(dsDir, file), 'utf8');
      if (/#[0-9a-fA-F]{3,8}\b/.test(src)) bad.push(file);
    }
    expect(bad).toEqual([]);
  });

  it('keeps server secrets out of dist/assets and stays under 250 KB gzip initial entry budget when built', () => {
    const assetsDir = path.join(appRoot, 'dist', 'assets');
    if (!fs.existsSync(assetsDir)) return;

    const forbidden = ['PAIR_INVITE_PEPPER', 'LIVEKIT_API_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'FCM_SERVICE_ACCOUNT'];
    const jsFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'));

    for (const file of jsFiles) {
      const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
      for (const secretName of forbidden) {
        expect(content.includes(secretName), `${file} leaked ${secretName}`).toBe(false);
      }
      if (/^index-[A-Za-z0-9_-]+\.js$/.test(file)) {
        const gzBytes = zlib.gzipSync(Buffer.from(content, 'utf8')).byteLength;
        expect(gzBytes).toBeLessThan(250 * 1024);
      }
    }
  });
});
