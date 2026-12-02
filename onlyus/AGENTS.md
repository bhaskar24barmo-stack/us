# AGENTS.md - ONLYUS (Design System v2.0.0)

ONLYUS is a private Android app for exactly two people (a couple).
Read this file fully before every task. Rules in section 1 are hard constraints.

---

## 1. Hard rules

1. **Couple is the tenant.** Every row of user data has `couple_id`. A couple has at most 2 members. A user belongs to at most 1 couple.
2. **Security lives in Postgres RLS**, never only in the client. Every table has RLS enabled and the `couple_rw` policy.
3. **Mutations are idempotent and optimistic.** Client generates a UUID (`client_id` / `id`), UI updates instantly, rollback on failure.
4. **Offline-first.** Reads come from local cache. Writes go through the outbox queue (retry backoff 1s, 2s, 4s ... 30s).
5. **No hardcoded colours, radii, shadows or fonts in components.** Use design tokens only. Fail any change that adds a hex value under `src/features` or `src/design/components`.
6. **Pure logic lives in `src/lib/*` with unit tests.** (dates, prompts, merge, outbox, pairing, pin, strings)
7. **One feature = one folder:** `src/features/<name>/{api.ts, store.ts, ui/, tests/}`.
8. **No secrets in the repo.** Use `.env` locally and edge function secrets on the server. LiveKit secret and pairing pepper never reach the client.
9. **Never log** message bodies, media paths or codes.
10. **Finish every task with:** typecheck, lint, tests run, and a list of what you actually verified. Do not claim a check you did not run.

## 2. Stack

React 18 + Vite + TypeScript (strict), Tailwind reading CSS variables, Zustand, TanStack Query, React Router, Capacitor 6 (Android), Supabase JS v2 (auth, Postgres, realtime, storage, edge functions), LiveKit client, Vitest, Playwright. Native: Kotlin (keyboard IME, home-screen widget).

## 3. Repo structure

```text
onlyus/
  AGENTS.md
  design/CHANGELOG.md
  supabase/migrations/        SQL schema, RLS, functions
  supabase/functions/         pair-create, pair-join, livekit-token, push-send
  src/lib/                    couple.ts pairing.ts merge.ts dates.ts prompts.ts outbox.ts pin.ts strings.ts
  src/design/                 tokens.css themes.ts components/
  src/features/               auth pairing home chat calls camera gallery journal notes dates bucket countdowns profile security
  android/app/src/main/java/com/onlyus/app/   keyboard/ widget/ MainActivity
```

## 4. Data model (couple-first)

Core: `profiles`, `couples(started_on)`, `couple_members(couple_id, user_id UNIQUE)`, `pair_invites(code_hash, expires_at, used_at)`, `pair_attempts(user_id, at)`.
Content (all have `couple_id`): `messages(client_id, kind, body, meta, reply_to, read_at, edited_at, deleted_at, UNIQUE(couple_id, client_id))`, `message_reactions`, `media_attachments`, `journal_entries(visibility, unlock_at, version)`, `shared_notes(version)`, `date_plans(status, version)`, `bucket_items(version)`, `countdowns`, `daily_answers(PK couple_id, day, user_id)`, `user_devices`, `call_log`.

Required SQL pieces:
- `is_member(cid)` security definer helper used by every policy.
- Trigger `enforce_two_members` on `couple_members`.
- `join_couple(p_hash)` and `create_couple(p_hash)` as security definer functions with `set search_path = public`.
- In `join_couple`, a **wrong code records a row in `pair_attempts` and RETURNS NULL**. Never raise an error there, because raising rolls back the attempt row and the 5-tries-per-15-minutes limit would never count.
- Storage bucket `private-media` (private). Path: `<couple_id>/<yyyy>/<uuid>.<ext>`. Policy keyed on the first path segment. Serve only through signed URLs (60 min).
- Trigger that flips `daily_answers.revealed` to true for both rows once both partners have answered.

## 5. Algorithms (implement exactly)

**Pairing.** Creator gets a random 6-digit code (`crypto.getRandomValues`). Store only `sha256(code + PAIR_PEPPER)`, expiry 15 min. Joiner calls `pair-join`, which hashes the code and calls `join_couple`. The code is a one-time key, never a room name.

**Send and sync.** Local row with `status: sending` -> outbox -> `upsert(... onConflict: 'couple_id,client_id', ignoreDuplicates: true)`. Realtime row replaces the pending row by `client_id`. Order by `(created_at, id)`. Keyset pagination upwards, 40 per page. Read receipts batched, at most once per 2 s. Typing is a broadcast event throttled to 1 per 3 s, expiring after 4 s.

**Merge (notes, plans, bucket, journal).** Update with `.eq('version', row.version)` and `version + 1`. On miss, fetch fresh and merge field by field: keep local value only if the partner did not change that field; otherwise keep the partner's value and show a conflict toast. Delete vs edit: delete wins, with an undo toast.

**Daily Reflection.** `bank[fnv1a(coupleId + yyyy-mm-dd) % bank.length]`. No server write. Partner answer stays hidden until both answered.

**Days Together.** Date-only maths in UTC from `started_on`, plus 1. Milestones: 100, 200, 365, 500, 1000, then every anniversary. Countdown label: `Today`, `Nd left`, `Nd ago`. Local notifications at 09:00 local, rebuilt whenever countdowns change. Widget updates at midnight.

**On This Day.** Same month and day as today, `taken_on < current_date`, grouped by years ago.

**Heartbeat.** Broadcast `pulse` every 600 ms while pressed, haptic 60 on / 90 off / 60 on. If both press within 1.5 s, play Love Storm on both. Nothing is stored.

**Presence.** Realtime presence on `couple:<id>` with `{ user_id, battery, charging, status_text }`. Battery read at most once per 60 s. Write `last_seen` when the app backgrounds.

**Calls.** `livekit-token` verifies the JWT and `couple_members`, signs a 10-minute token for room `call:<couple_id>`. Caller inserts `call_log` and sends an FCM data push `incoming_call`.

**App lock.** 6-digit PIN, PBKDF2-SHA256, 210,000 iterations, 16-byte random salt. Auto-lock after 30 s in background. After 5 wrong attempts: 30 s delay, doubling. Biometrics are a convenience on top of the PIN, never a bypass.

**Push.** Database webhook on `messages` insert calls `push-send`. Previews off by default. Request `POST_NOTIFICATIONS` at a sensible moment, not at first launch.

## 6. Design system v2.0.0

**Principles:** private, warm, quiet. Glass surfaces, one accent per theme, serif only for emotional moments (counter, letters, section titles), sans for all UI.

**Type:** Instrument Serif (display), Plus Jakarta Sans 400/500/600/700 (UI). Scale 12 / 14 / 16 / 20 / 28 / 44. Tabular figures for counters.

**Grid and spacing:** 4 px base. Tokens `space-1..space-8` = 4, 8, 12, 16, 20, 24, 28, 32. Screen margin 16, gutter 12, section gap 24, card padding 16. Radii: 12 inputs, 20 cards, 28 sheets, 999 chips and avatars. Content column max 480, centred. Design at 390 dp, support 360 to 430.

**Zones:** header 56 dp, tab bar 64 dp + bottom inset, chat composer 56 dp minimum above the keyboard. Safe areas via `env(safe-area-inset-*)`.

**Tokens (defined once, redefined per `[data-theme]`):**
`--bg-primary --bg-secondary --surface-card --surface-elevated --surface-sunken --text-primary --text-secondary --text-muted --text-danger --border-subtle --border-strong --accent-primary --accent-secondary --accent-soft --glass-bg --glass-border --glass-highlight --card-shadow --bubble-mine --bubble-theirs --bubble-text-mine --bubble-text-theirs --status-bar --splash-bg`

| Theme | Canvas | Accent |
|---|---|---|
| Midnight (default dark) | #0d0d11 | #e11d48 |
| Warm Cream (light) | #faf6f0 | #be123c |
| Rose Velvet | #160910 | #fb7185 |
| Oceanic Dusk | #07111d | #38bdf8 |
| Emerald Nocturne | #06130d | #34d399 |
| System Auto | follows OS between Midnight and Warm Cream | |

Chat bubble styles (Rose, Ocean, AMOLED, Lavender) are variants of the `--bubble-*` tokens on top of the active theme. Splash and status bar colours come from `--splash-bg` and `--status-bar`; status bar icon style flips for Warm Cream.

**Alignment rules:** text left-aligned (centre only for counter hero, empty states, PIN pad). Icons 24 dp (20 in chips). Avatars 32 / 48 / 96 with a 3 dp aura ring outside. Rows 56 dp minimum. Primary actions in the bottom 40%. Tap targets at least 44 x 44 dp. One hero per screen, first card under the header.

**Layers (z-index):** content 0, sticky bars 10, sheets 30, overlays (Love Storm, incoming call) 40, lock screen 50.

**Motion:** spring 280/26 for sheets and cards, 180 ms ease-out for taps, tilt only on hero cards. Respect reduced motion (fade only).

**Versioning:** `DESIGN_VERSION = '2.0.0'` in code, same value at the top of `tokens.css` and in `design/CHANGELOG.md`. MAJOR = token renamed or removed, MINOR = token, component or screen added, PATCH = value tweak.

## 7. Navigation

```text
Splash -> Lock (if enabled) -> Auth -> Pairing -> Onboarding -> MAIN SHELL
MAIN SHELL tabs: Home /home | Chats /chats | Memories /memories | Us /us | More /more
Pushed: /chats/camera /chats/calls /memories/:id /us/countdowns /us/bucket /us/dates /us/notes /us/journal /more/profile /more/security /more/themes /more/notifications
```

Tab bar hides only in the chat thread, camera and photo viewer. Tab state is preserved. Deep links: `onlyus://join?c=<code>`, `onlyus://chat` (open after the lock screen).

**Every list screen must implement these states:** Loading (skeleton in the same layout), Empty (one sentence + one action), Offline (banner, writes queued), Partner not paired (pairing card, locked previews), Partner away (last seen, never an error), Error (inline message with retry), Locked (no content in the app switcher).

All user-facing text lives in `src/lib/strings.ts`. Tone: warm, short, second person, no exclamation marks in errors.

## 8. Task sequence

Run one task at a time. Show a plan (files to touch, tests to add) before coding. A task is done only when its gate passes.

| # | Task | Gate |
|---|---|---|
| P1 | Scaffold: Vite, TS strict, Tailwind on CSS variables, Zustand, TanStack Query, Router, Capacitor android (`com.onlyus.app`), Vitest, ESLint, folder structure, `.env.example` | `dev`, `typecheck`, `test` run |
| P2 | Design system: tokens, 5 themes + auto, fonts, GlassCard, Sheet, Button, Chip, Avatar, EmptyState, Toast, ListRow, `/design-lab` | Every component visible in every theme, no hex outside tokens |
| P13 | App shell: safe areas, header, tab bar, routes, launch flow with guards, Skeleton, state patterns | Shell works at 360 / 390 / 430 dp |
| P3 | Database: migrations for all tables, RLS, helpers, storage policy, two-member trigger | SQL tests: couple B cannot read or write couple A rows; third user cannot join |
| P4 | Auth and pairing (edge functions, hashed one-time code, join RPC, deep link) | Wrong code x5 locks out; no default code exists anywhere |
| P5 | Sync engine: outbox, `useCoupleTable`, realtime, keyset pagination, merge | Merge tests: no conflict, same-field, different-field, delete vs edit |
| P6 | Home: CounterHero, mood, presence, Daily Reflection, Heartbeat, Love Storm | Reflection reveals only after both answer |
| P7 | Chat: text, GIF, stickers, voice, reply, reactions, delete, edit, receipts, typing | Airplane-mode test: 5 offline messages arrive once, in order |
| P8 | Camera and Gallery: capture, filters, crop, draw, captions, favourites, On This Day | Send and Save creates message + `media_attachments` |
| P9 | Journal, notes, dates, bucket, countdowns, Shared Moments timeline | Two devices edit one note: no data loss, conflict toast |
| P10 | Calls and push: `livekit-token`, `push-send`, call UI, FCM tokens | Incoming call rings; secret absent from client bundle |
| P11 | Security and profile: PIN, lockout, biometrics, themes, backup, account deletion | Deletion removes all of that user's rows and storage objects |
| P12 | Android native: keyboard IME (local data only, never the Supabase session), widget, splash and status colours, release signing | Widget updates at midnight; keyboard inserts GIF or falls back to link |
| P14 | Alignment audit: Playwright screenshots at 360 / 390 / 430 in all 5 themes | Fails on overflow, tap target under 44 dp, contrast under 4.5:1, hex in components, version mismatch |

## 9. Definition of done (whole app)

- Pairing works; a third account cannot join; a stranger fails after 5 guesses.
- A user in couple B gets zero rows from couple A on every table and storage path.
- Offline send then reconnect: no duplicates, correct order.
- Both partners see the same Daily Reflection question.
- Splash, status bar and first paint match in every theme.
- About screen shows app version and design version 2.0.0.
- Initial JS under 250 KB gzipped (LiveKit, camera, zip are lazy). First screen interactive under 2 s on a mid-range phone.
- Permissions requested only when the feature is first used, with a one-line reason. In-app account deletion and privacy policy link exist.

## 10. If you get stuck

Restate the plan and list the files you will touch. Split the task into a smaller one. Read the failing test output before changing code. Never mark a task finished without listing the checks you ran.
