---
name: ONLYUS Design System
description: Editorial intimate sanctuary for a private two-person app across 5 themes (Midnight, Warm Cream, Rose Velvet, Oceanic Dusk, Emerald Nocturne).
colors:
  midnight-outer: "#06040b"
  midnight-canvas: "#0b0614"
  midnight-surface: "#151021"
  midnight-elevated: "#1d162c"
  midnight-ink: "#f5f0eb"
  cream-outer: "#ece4d8"
  cream-canvas: "#faf6f0"
  cream-surface: "#fffdf9"
  cream-elevated: "#ffffff"
  cream-ink: "#1f171b"
  accent-crimson: "#e11d48"
  accent-crimson-deep: "#be123c"
  accent-champagne: "#d9a45b"
  semantic-success: "#10b981"
  semantic-warning: "#d97706"
  semantic-danger: "#e11d48"
typography:
  display:
    fontFamily: "\"Newsreader\", Georgia, serif"
    fontSize: "2.75rem"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "\"Newsreader\", Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "\"DM Sans\", -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "\"DM Sans\", -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "-0.005em"
  label:
    fontFamily: "\"DM Sans\", -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.02em"
  mono:
    fontFamily: "\"JetBrains Mono\", ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.04em"
rounded:
  control: "12px"
  surface: "16px"
  sheet: "24px"
  pill: "9999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-6: "24px"
  space-8: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent-crimson}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: "10px 18px"
  button-secondary:
    backgroundColor: "{colors.midnight-elevated}"
    textColor: "{colors.midnight-ink}"
    rounded: "{rounded.control}"
    padding: "10px 18px"
  card-surface:
    backgroundColor: "{colors.midnight-surface}"
    textColor: "{colors.midnight-ink}"
    rounded: "{rounded.surface}"
    padding: "16px"
  input-field:
    backgroundColor: "{colors.midnight-elevated}"
    textColor: "{colors.midnight-ink}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
---

## Overview

ONLYUS is designed as a warm, private editorial sanctuary for two people. Every screen uses semantic CSS variables defined once per `[data-theme]` attribute (`dark`, `cream`, `rose`, `ocean`, `emerald`) so dark, light, and tinted atmospheres share a single token contract with zero component-level color hardcoding.

## Colors

- **Token Purity:** Feature and design-system TSX files must use CSS custom properties (`var(--surface-*)`, `var(--text-*)`, `var(--border-*)`, `var(--accent-*)`, `var(--semantic-*)`) and never embed raw `#hex` literals or `text-white/*` dark-mode assumptions.
- **5 Native Themes (`[data-theme]`):**
  - `dark` (Midnight): Plum-obsidian canvas (`#0b0614`), warm alabaster text (`#f5f0eb`), carmine accent (`#e11d48`), champagne highlight (`#d9a45b`).
  - `cream` (Warm Cream): Warm parchment canvas (`#faf6f0`), espresso ink (`#1f171b`), deep rose-crimson accent (`#be123c`).
  - `rose` (Rose Velvet): Deep garnet canvas (`#160910`), blush ivory ink (`#fff4f7`), velvet rose accent (`#fb7185`).
  - `ocean` (Oceanic Dusk): Deep slate-navy canvas (`#07111d`), cool mist ink (`#f0f7fc`), clear oceanic accent (`#0ea5e9`).
  - `emerald` (Emerald Nocturne): Deep forest canvas (`#06130d`), sage white ink (`#eefaf4`), emerald accent (`#10b981`).
- **Contrast:** Primary and secondary text achieve >= 4.5:1 contrast ratio against `--surface-canvas` across every theme, verified automatically by `alignment.test.ts`.
- **No AI Neon/Purple Gradients:** Avoid violet/indigo-purple UI gradients and gradient-clipped heading text. Primary emphasis uses solid saturated accent fills or subtle directional depth.

## Typography

- **Display & Emotional Moments:** `Newsreader` (serif with optical warmth and crisp italic contrast) for brand wordmark, hero numerals (`tabular-nums`), letter headers, and section titles.
- **UI & Long-Form Body:** `DM Sans` (`400 / 500 / 600 / 700`) for navigation, controls, forms, lists, and message threads (`>= 16px` inside form inputs to prevent mobile zoom).
- **Codes, Timers & Diagnostics:** `JetBrains Mono` with `tabular-nums`.

## Layout

- **Base Grid:** `4px` base (`--space-1`..`--space-8`). Mobile horizontal padding `16px` (`px-4`), desktop/tablet `24px–32px` (`md:px-8`), vertical section rhythm `24px` (`space-6`).
- **Responsive Breakpoints:**
  - Mobile (`< 768px`): Single-column max-width `480px`–`640px`, fixed `56px` sticky `ScreenHeader` + safe-area top inset, fixed `64px` `BottomNav` + safe-area bottom inset (hidden only in `/chats` and `/camera`).
  - Tablet (`768px–1023px`) & Desktop (`>= 1024px`): Persistent left `DesktopSidebar` (`w-64 lg:w-72`), centered responsive workspace (`max-w-5xl` to `max-w-6xl`), `Dialog` / centered overlay sheets at `md+` instead of narrow bottom drawers.
- **Z-Index Layers:** Content (`0`), sticky bars (`10`), sheets/dialogs (`30`), active overlays/toasts (`40`), PIN lock screen (`50`).

## Elevation & Depth

- Use **one clear elevation mechanism per surface**: crisp `1px` border (`--border-subtle` / `--border-strong`) with understated offset shadow (`--card-shadow`), avoiding heavy stacked blur layers or glowing neon halos.

## Shapes

- Controls (`Button`, `Input`, `Select`, icon buttons): `12px` (`rounded-[12px]`).
- Surface cards (`Card`, panels): `16px` (`rounded-[16px]`).
- Drawers/Sheets/Dialogs: `24px` (`rounded-t-[24px]` mobile sheet, `rounded-[20px]` desktop dialog).
- Pills, avatars, switches, and status chips: `rounded-full`.

## Components

- Canonical primitives in `onlyus/src/design-system/`:
  - `Button` (`primary | secondary | ghost | danger`, `sm | md | lg`, `min-h-[44px]`, exponential tap transition)
  - `Card` (`surface | elevated | outline | sunken`, optional `interactive`)
  - `Input` & `Textarea` & `Select` (semantic token surfaces, `12px` radius, `min-h-[44px]`, accessible labels/errors)
  - `Switch` (accessible `role="switch"` toggle replacing ad-hoc inline switches)
  - `Badge` (`neutral | accent | success | warning | danger`)
  - `ScreenHeader` (canonical `56px` top bar with optional back control, left-aligned serif/sans title, 1–2 right actions)
  - `Sheet` (mobile bottom drawer -> `md+` centered modal dialog)
  - `EmptyState`, `Skeleton`, `InlineBanner` (unified loading, empty, error, offline, and unpaired states)

## Do's and Don'ts

- **Do:** Use semantic variables (`text-[var(--text-primary)]`, `bg-[var(--surface-card)]`, `border-[var(--border-subtle)]`) in every component and page.
- **Do:** Use smooth exponential easing (`cubic-bezier(0.16, 1, 0.3, 1)`) and graceful opacity/duration fallbacks under `prefers-reduced-motion: reduce`.
- **Don't:** Use `text-white/*` or `bg-white/*` outside explicitly media-darkened overlays, gradient-clipped headings, `animate-bounce`, eyebrow kickers above titles, or nested border-inside-border cards.
