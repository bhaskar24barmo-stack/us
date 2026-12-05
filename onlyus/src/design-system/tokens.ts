/**
 * ONLYUS v2 Design Tokens
 * Structured design parameters ensuring warm, calm, intimate visual hierarchy.
 */

export const APP_VERSION = '1.2.0';
export const DESIGN_VERSION = '2.0.0';

export const DEFAULT_ACCENT_COLOR = '#e11d48';
export const ACCENT_PALETTE = ['#e11d48', '#d9a45b', '#0284c7', '#10b981', '#d97706', '#fb7185'] as const;
export const DRAW_PALETTE = ['#e11d48', '#d9a45b', '#ffffff', '#0ea5e9', '#10b981'] as const;

export const FRAME_STYLES = [
  {
    id: 'luminous',
    label: 'Luminous Pro',
    desc: 'Double-rim glow bezel & inner specular sheen',
  },
  {
    id: 'champagne',
    label: 'Champagne Rim',
    desc: 'Warm gold metallic hairline & gallery shadow',
  },
  {
    id: 'obsidian',
    label: 'Obsidian Crisp',
    desc: 'Precision surgical hairline & deep elevation',
  },
  {
    id: 'glass',
    label: 'Frosted Glass',
    desc: 'Soft diffused perimeter & calm tint',
  },
] as const;

export const AURA_RINGS = [
  { id: 'heartbeat', label: 'Pulse Glow', desc: 'Rhythmic rose-crimson double halo' },
  { id: 'golden', label: 'Champagne', desc: 'Luminous warm gold metallic bezel' },
  { id: 'celestial', label: 'Celestial', desc: 'Iris-violet to sky-cyan orbital ring' },
  { id: 'flame', label: 'Streak Amber', desc: 'Blazing amber-coral gradient halo' },
  { id: 'rose', label: 'Velvet Bloom', desc: 'Focused accent outer rim' },
  { id: 'none', label: 'Hairline', desc: 'Minimal architectural ring' },
] as const;

export const TOKENS = {
  // Theme Modes
  themes: ['dark', 'cream', 'rose', 'ocean', 'emerald', 'auto'] as const,

  // Radii Specs (Design System v2.0.0)
  radius: {
    card: 'rounded-[16px]',
    nested: 'rounded-[12px]',
    sheet: 'rounded-t-[24px]',
    pill: 'rounded-full',
    input: 'rounded-[12px]',
    button: 'rounded-[12px]',
  },

  // Touch targets (minimum 44px accessible)
  touchTarget: 'min-h-[44px] min-w-[44px]',

  // Spring physics for Framer Motion
  spring: {
    tap: { scale: 0.96 },
    subtleTap: { scale: 0.98 },
    pop: { type: 'spring', stiffness: 420, damping: 28 },
    smooth: { type: 'spring', stiffness: 300, damping: 30 },
    gentle: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
  },

  // Color constants
  colors: {
    rose: '#ff4d8d',
    roseGlow: '#ff75a0',
    violet: '#8b5cf6',
    dark: {
      bg: '#0b0614',
      surface: 'rgba(255, 255, 255, 0.06)',
      surfaceStrong: 'rgba(255, 255, 255, 0.12)',
      border: 'rgba(255, 255, 255, 0.12)',
      textPrimary: '#ffffff',
      textSecondary: 'rgba(255, 255, 255, 0.65)',
      textMuted: 'rgba(255, 255, 255, 0.40)',
    },
    cream: {
      bg: '#faf6f0',
      surface: '#ffffff',
      surfaceSoft: '#f3ece1',
      border: 'rgba(180, 150, 130, 0.22)',
      textPrimary: '#241a24',
      textSecondary: '#6e5d6a',
      textMuted: '#9e8d9a',
    },
  },
} as const;

export type ThemeMode = (typeof TOKENS.themes)[number];
export type ResolvedTheme = 'dark' | 'cream' | 'rose' | 'ocean' | 'emerald';

export const THEME_META: Record<
  Exclude<ThemeMode, 'auto'>,
  { label: string; bgHex: string; swatch: string; isLight?: boolean }
> = {
  dark: { label: 'Midnight', bgHex: '#0b0614', swatch: 'linear-gradient(135deg, #1d162c, #e11d48)' },
  cream: { label: 'Warm Cream', bgHex: '#faf6f0', swatch: 'linear-gradient(135deg, #faf6f0, #be123c)', isLight: true },
  rose: { label: 'Rose Velvet', bgHex: '#160910', swatch: 'linear-gradient(135deg, #3b0a26, #fb7185)' },
  ocean: { label: 'Oceanic', bgHex: '#07111d', swatch: 'linear-gradient(135deg, #0c2642, #0ea5e9)' },
  emerald: { label: 'Emerald', bgHex: '#06130d', swatch: 'linear-gradient(135deg, #093022, #10b981)' },
};

export function resolveThemeMode(mode?: string): ResolvedTheme {
  if (mode === 'cream' || mode === 'light') {
    return 'cream';
  }
  if (mode === 'rose' || mode === 'ocean' || mode === 'emerald') {
    return mode;
  }
  if (mode === 'auto') {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-color-scheme: light)')?.matches) {
        return 'cream';
      }
      if (window.matchMedia('(prefers-color-scheme: dark)')?.matches) {
        return 'dark';
      }
    }
    return 'dark';
  }
  return 'dark';
}

export function applyThemeToDocument(mode?: string, chatTheme?: string, frameStyle?: string): ResolvedTheme {
  const resolved = resolveThemeMode(mode);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
    if (chatTheme) {
      document.documentElement.setAttribute('data-chat-theme', chatTheme);
    }
    document.documentElement.setAttribute('data-frame', frameStyle || 'luminous');
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', THEME_META[resolved].bgHex);
    }
  }
  return resolved;
}
