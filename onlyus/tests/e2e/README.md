# ONLYUS v2 (`com.onlyus.app`) — E2E Test Suite

Opaque-box, requirement-driven End-to-End verification suite covering **Features F1–F22** across **Tiers 1–4**, derived from `ORIGINAL_REQUEST.md` (R1–R6) and `PROJECT.md`.

---

## Dual-Layer Architecture

### Layer 1 — Contract & Full-Stack Verification (`node --test`)
- **Files**:
  - `helpers/contract.mjs` — Safe repo readers, comment/literal-stripped PostgreSQL additive SQL analyzer, GIF87a/GIF89a binary magic validator, dynamic `AndroidManifest.xml` / XML / Kotlin / Gradle discoverers, and `RemoteViews` layout validator.
  - `tier1-design-polish.test.mjs` — Tier 1 core contracts for **F1–F8** (48 tests, ≥ 6 per feature).
  - `tier1-messaging-android-features.test.mjs` — Tier 1 core contracts for **F9–F22** (77 tests, ≥ 5 per feature).
  - `tier2-boundaries-guards.test.mjs` — Validator self-tests (10 tests) + Tier 2 boundaries, negative guards, and edge cases for **F1–F22** (110 tests, ≥ 5 per feature).
  - `tier3-tier4-scenarios.test.mjs` — Tier 3 pairwise cross-feature combinations (24 tests) + Tier 4 end-to-end user & release acceptance scenarios (11 scenarios).
- **Command** (from `onlyus/`):
  ```bash
  node --test "tests/e2e/*.test.mjs"
  ```
  *(Note: quote the glob in Windows PowerShell so Node v22 expands `"tests/e2e/*.test.mjs"` directly.)*
- **Zero external npm dependencies**: Runs natively on Node `v22+` against the repository immediately at any milestone stage.

### Layer 2 — Behavioral Runtime Suite (`vitest`)
- **Files**:
  - `vitest.e2e.config.ts` — Dedicated Vitest configuration (`jsdom`, `@` -> `../../src` alias, `setupFiles: ['tests/e2e/behavioral/setup.ts']`, `include: ['tests/e2e/behavioral/**/*.test.{ts,tsx}']`), runnable independently even when root `vitest.config.ts` excludes `tests/e2e/**`.
  - `behavioral/setup.ts` — `jsdom` (`scrollIntoView`, `ResizeObserver`, `IntersectionObserver` polyfills) + `fake-indexeddb/auto`, controllable `matchMedia` & `localStorage` isolation (`onlyus.v4`), React 18 `createRoot` + `act` DOM helper, and clean mocks for `@capacitor/{core,haptics,preferences,push-notifications,network,app,local-notifications}`.
  - `behavioral/design-theme-screens.test.tsx` — Live DOM tests for `@/design-system` (`Button`, `Card`, `EmptyState`, `Skeleton`, `Sheet`, `Input`), `auto`/`dark`/`cream`/`light` theme resolution, and R1 screens including `ActiveCallOverlay` and `GalleryPage` Photo of the Day hero (F1–F8).
  - `behavioral/outbox-fcm.test.ts` — Live `fake-indexeddb` (`onlyus-chat-db`/`outbox` with `beforeEach` store cleanup) state transitions (`queued`/`pending` → `sending` → `sent`, `failed` + `attempts` + `lastError` → `retryOutboxMessage`), offline guards, media blob queuing, `ChatPage` outbox UI + tap-to-retry DOM test, and `registerAndroidFcmPush` native vs web behavior (F9–F11).
  - `behavioral/couple-features-backup.test.ts` — Live `JSZip` archive generation & `JSZip.loadAsync()` round-trip verification, `@capacitor/preferences` (`onlyus_widget_state`) bridge payload, interactive Date Planner, Missing You, Shared Notes, On This Day, and What's New / Feature Tour behavioral tests (F15–F21).
- **Command** (from `onlyus/`, enabled once M1 installs `vitest`, `jsdom`, `fake-indexeddb`, `jszip`, `@capacitor/push-notifications`):
  ```bash
  npx vitest run --config tests/e2e/vitest.e2e.config.ts
  ```

---

## Tier 1–4 Coverage Matrix

| Feature | Description | Tier 1 | Tier 2 | Tier 3 | Tier 4 |
|---|---|:---:|:---:|:---:|:---:|
| F1 | Design System & Theme Parity | 6 | 5 | ✓ | ✓ |
| F2 | Polish `HomePage.tsx` | 6 | 5 | ✓ | ✓ |
| F3 | Polish `ChatPage.tsx` | 6 | 5 | ✓ | ✓ |
| F4 | Polish `CallsPage.tsx` & `ActiveCallOverlay.tsx` | 6 | 5 | ✓ | ✓ |
| F5 | Polish `GalleryPage.tsx` | 6 | 5 | ✓ | ✓ |
| F6 | Polish `JournalPage.tsx` | 6 | 5 | ✓ | ✓ |
| F7 | Polish `BucketListPage.tsx`, `CountdownsPage.tsx` & `UsHubPage.tsx` | 6 | 5 | ✓ | ✓ |
| F8 | Polish `SecuritySettings.tsx` | 6 | 5 | ✓ | ✓ |
| F9 | Chat Outbox Visible States | 5 | 5 | ✓ | ✓ |
| F10 | IndexedDB Offline Retry Queue | 6 | 5 | ✓ | ✓ |
| F11 | FCM JS Bridge & Additive Backend | 6 | 5 | ✓ | ✓ |
| F12 | Android Toolchain & Native FCM Wakeups | 6 | 5 | ✓ | ✓ |
| F13 | Couple Keyboard (`InputMethodService`) | 6 | 5 | ✓ | ✓ |
| F14 | Couple Keyboard Room DB & Offline GIFs | 6 | 5 | ✓ | ✓ |
| F15 | Android Home Screen Widgets | 6 | 5 | ✓ | ✓ |
| F16 | Shared Date Planner / Calendar | 5 | 5 | ✓ | ✓ |
| F17 | Missing You Button | 5 | 5 | ✓ | ✓ |
| F18 | Shared Notes / Lists | 5 | 5 | ✓ | ✓ |
| F19 | On This Day Memories | 5 | 5 | ✓ | ✓ |
| F20 | Backup & Export to ZIP | 5 | 5 | ✓ | ✓ |
| F21 | What's New Sheet & Feature Tour | 5 | 5 | ✓ | ✓ |
| F22 | Release Readiness, Version Bump, Keystore & CI | 6 | 5 | ✓ | ✓ |
| **Self-Tests** | **SQL Analyzer, GIF Magic-Bytes, Manifest & RemoteViews** | — | **13** | — | — |
| **Totals** | **283 Layer 1 tests + Behavioral Layer 2** | **125** | **123** | **24** | **11** |

---

## Expected Baseline vs Post-M5 Status

- **Baseline (`v1.1.3` pre-M1)**:
  - Layer 1 (`node --test "tests/e2e/*.test.mjs"`): executes all **283 tests** cleanly with **0 uncaught crashes**; all **13 `[SELF-TEST]`** checks and existing baseline invariants pass, while unimplemented v2 features fail cleanly with descriptive `AssertionError`s.
  - Layer 2 (`npx vitest run --config tests/e2e/vitest.e2e.config.ts`): blocked until M1 installs `vitest`, `jsdom`, `fake-indexeddb`, `jszip`, and `@capacitor/push-notifications`.
- **Post-M5 / M6 Release Gate**:
  - **100% pass** across all 283 Layer 1 tests AND all Layer 2 Vitest behavioral tests, alongside `npm run typecheck`, `npm run lint`, `npm run build`, `npx cap sync android`, and `./gradlew testDebugUnitTest assembleDebug`.
