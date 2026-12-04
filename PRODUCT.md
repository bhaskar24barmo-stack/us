# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

*Note on operating environment (inferred from codebase and user "go" approval): React 18 SPA (`onlyus/`) bundled both as a responsive PWA/web companion and wrapped in Capacitor 6 (`com.onlyus.app`) for Android APK delivery.*

## Users

Two people in a private committed relationship ("couple-first" single-couple tenant) staying emotionally connected day-to-day across mobile devices and desktop companions.

## Product Purpose

ONLYUS provides an intimate, distraction-free private sanctuary exclusively for two partners — combining ephemeral & persistent messaging, live audio/video calling, shared memories, daily reflections, collaborative notes/plans/bucket lists, live mood/battery presence, and simultaneous heartbeat touch without social feeds, third parties, or algorithmic clutter.

## Positioning

A private two-person universe enforced by Postgres Row-Level Security (`couple_id`, max 2 members per couple) and mutual QR/code pairing approval — designed for quiet warmth, offline-first resilience, and real-time intimacy rather than public social networking.

## Operating Context

- Daily morning/evening check-ins on Android (Capacitor APK) and desktop web browsers across dark rooms (Midnight/Rose/Ocean/Emerald) and daylight environments (Warm Cream / System Auto).
- Real-time background/foreground transitions requiring 6-digit PIN/biometric privacy lock (`LockGate`), offline message outbox syncing (`onlyus/src/features/chat/outbox.ts`), native Android OAuth deep links (`com.onlyus.app://login-callback`, `onlyus://`), and FCM push/local notifications.

## Capabilities and Constraints

- **Must preserve cleanly across all redesigns:**
  - All 19 routes in `onlyus/src/app/App.tsx`, navigation flows, deep-link handlers, `SplashAndOnboarding`, `LockGate`, `ActiveCallOverlay`, `MediaViewerModal`, `CommandPalette`, and `NotificationCenter`.
  - Supabase auth (`signIn`, `signUp`, `signInWithGoogle`, `signInWithOtp`, `verifyOtp`, password recovery), Realtime subscriptions, Edge Functions (`pair-create`, `pair-join`, `delete-account`, `livekit-token`, `send-push`), IndexedDB/localStorage persistence (`onlyus.v5`), and Capacitor native bridges.
  - Zero `#hex` literals in `onlyus/src/design-system/*.tsx` and `onlyus/src/features/**`, plus `DESIGN_VERSION = '2.0.0'` parity with `onlyus/design/CHANGELOG.md` (`alignment.test.ts` & `designSystem.test.tsx`).
  - Existing centralized microcopy registry in `onlyus/src/lib/strings.ts` (`COPY`).

## Brand Commitments

- **Name:** ONLYUS
- **Voice & Tone:** Warm, personal, calm, succinct second-person phrasing without technical jargon or exclamation marks in error messages.
- **Multi-Theme Support:** Midnight (default dark), Warm Cream (light), Rose Velvet, Oceanic Dusk, Emerald Nocturne, and System Auto.

## Evidence on Hand

- Production React/TS/Tailwind application under `onlyus/src/` with 19 routes, design primitives in `onlyus/src/design-system/`, unit/alignment tests under `onlyus/src/**/__tests__/`, and Playwright E2E checks in `onlyus/tests/e2e/`.
- Android Capacitor shell under `onlyus/android/` and compiled APK artifacts at repo root.

## Product Principles

1. **Two-person intimacy first:** Every screen prioritizes partner connection, clarity, and calm hierarchy over noisy chrome.
2. **Respectful privacy:** Lock screens, hidden notification previews by default, and muted surfaces leave zero leak in shared spaces.
3. **Offline & mobile reliability:** Touch targets (`>= 44x44px`), safe-area insets, pinch-zoom access, and optimistic queues never stall the user.
4. **Honest material craft:** Crisp borders, single elevation layer, purposeful typography (`Newsreader` + `DM Sans`), and zero purple/AI clichés.
