# ONLYUS Design System Changelog

## App v1.2.1
- Fixed invite link generation in Android APK so Copy Link, QR code, and Share always use `https://onlyus-nu.vercel.app/?join=ONLYUS-XXXXXX` instead of `localhost`, with reliable WebView clipboard fallback and a 1-tap WhatsApp invite button.
- Hardened couple pairing handshakes with pre-login `?join=` persistence, forced realtime hydration (`force = true`), 4-second fallback polling while waiting, explicit Check Status refresh, and Android App Link handling for `/?join=`.
- Upgraded Android phone notifications with WhatsApp-style high-importance lockscreen channels (`onlyus-alerts`, `onlyus-pairing`, `onlyus-calls`), notification grouping, realtime `public.notifications` triggers, and auto-clearing delivered chat alerts when opening `/chats`.

## App v1.2.0
- Eliminated auth/realtime sync loops, added instant WebSocket + direct database delivery, and fixed photo upload/download/retry across Chat, Camera, Gallery, Snap Viewer, and Home.
- Upgraded voice notes to Opus-first with live mic level metering and added pre-warmed audio unlock + WebRTC P2P fallback alongside LiveKit HD calls.
- Added Android scoped storage & media permissions (`READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`) and multi-target native file saving (`Documents/ONLYUS` -> `Download/ONLYUS` -> system Share).

## App v1.1.0
- Responsive laptop/desktop split layouts across onboarding (`/welcome`, `/login`, `/setup`, `/pair`, `/permissions`), Home, Us Hub, Calls, Profile, and More.
- Partner pairing Edge Functions (`pair-create`, `pair-join`, `livekit-token`, `delete-account`) upgraded with full CORS preflight support, solo-room cleanup, and database unlink sync.
- Instant PWA service worker activation (`skipWaiting` + `clientsClaim`) and Cream theme contrast hardening for solid accent controls.

## v2.0.0
- Added `DESIGN_VERSION` (`2.0.0`) and `APP_VERSION` (`1.0.0`) constants synced to More -> About.
- Standardized CSS token vocabulary in `index.css` across all 5 themes (`dark`, `cream`, `rose`, `ocean`, `emerald`) plus `auto`: added `--space-1`..`--space-8` (4px base grid), `--z-*` elevation layers, `--splash-bg`, `--status-bar`, `--accent-secondary`, and unified `--bubble-*` chat theme variables.
- Aligned fixed layout zones: `56px` sticky header, `16px` mobile screen margins, `24px` section rhythm, `12px` grid gutters, `20px` card radii (`12px` nested), `56px` minimum list rows with inset dividers, and `44x44px` minimum tap targets.
- Standardized `AvatarBubble` to 3 canonical sizes (`32px`, `48px`, `96px`) with a `3px` outer Aura ring.
- Aligned Home, Chat (`78%` max bubble width, 2-minute consecutive grouping, `56px` composer), Memories (`120px` hero strip + 3-column 4px-gap square grid), Us (`2x2` `104px` cards + Journey summary), and More (`56px` rows + Design System v2.0.0 version).
