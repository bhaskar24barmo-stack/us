import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSafe, readJsonSafe, readTextSafe } from './helpers/contract.mjs';

const requireFile = (relPath) => {
  const text = readTextSafe(relPath);
  assert.notEqual(text, null, `Expected file to exist: ${relPath}`);
  return text;
};

describe('Tier 1 — Phase 2 Design System, Theme Parity & Screen Polish (F1–F8)', () => {
  // =========================================================================
  // F1: Design System & Theme Parity (6 tests)
  // =========================================================================
  test('[F1][T1] design-system barrel exports tokens, Button, Card, Sheet, Input, EmptyState, Skeleton', () => {
    const barrel = requireFile('src/design-system/index.ts');
    for (const sym of ['tokens', 'Button', 'Card', 'Sheet', 'Input', 'EmptyState', 'Skeleton']) {
      assert.match(barrel, new RegExp(`['"]\\./${sym}['"]`), `Barrel must re-export ./${sym}`);
    }
  });

  test('[F1][T1] TOKENS defines dark, cream, auto themes and complete color palettes', () => {
    const tokens = requireFile('src/design-system/tokens.ts');
    assert.match(tokens, /themes:\s*\[\s*['"]dark['"]\s*,\s*['"]cream['"]\s*,\s*['"]auto['"]\s*\]/);
    assert.match(tokens, /dark:\s*\{[\s\S]*?bg:\s*['"]#0b0614['"]/);
    assert.match(tokens, /cream:\s*\{[\s\S]*?bg:\s*['"]#faf6f0['"]/);
    assert.match(tokens, /touchTarget:/);
  });

  test('[F1][T1] index.css defines :root dark tokens, [data-theme="cream"] tokens, and .font-serif-love', () => {
    const css = requireFile('src/styles/index.css');
    assert.match(css, /:root\s*\{[\s\S]*?--bg-primary:\s*#0b0614/);
    assert.match(css, /\[data-theme="cream"\][\s\S]*?--bg-primary:\s*#faf6f0/);
    assert.match(css, /\.font-serif-love\s*\{[\s\S]*?font-family:[^}]*Playfair Display/);
  });

  test('[F1][T1] index.css provides [data-theme="cream"] overrides for design-system opacity/surface utilities', () => {
    const css = requireFile('src/styles/index.css');
    assert.match(css, /\[data-theme="cream"\]\s+\.glass\b/);
    assert.match(css, /\[data-theme="cream"\]\s+\.glass-strong\b/);
    assert.match(css, /\[data-theme="cream"\]\s+\.text-white\\\/40\b/, 'Cream theme must override .text-white/40 used by Input & helper text');
    assert.match(css, /\[data-theme="cream"\]\s+\.text-white\\\/90\b/, 'Cream theme must override .text-white/90 used by Button secondary');
    assert.match(css, /\[data-theme="cream"\]\s+\.bg-white\\\/10\b/, 'Cream theme must override .bg-white/10');
    assert.match(css, /\[data-theme="cream"\]\s+\.border-white\\\/20\b/, 'Cream theme must override .border-white/20 used by Card solid & Sheet');
  });

  test('[F1][T1] src/copy.ts exports COPY with required v2 namespaces', () => {
    const copy = requireFile('src/copy.ts');
    assert.match(copy, /export\s+const\s+COPY\s*=/);
    for (const ns of ['nav:', 'actions:', 'home:', 'chat:', 'calls:', 'memories:', 'us:', 'more:', 'outbox:', 'errors:']) {
      assert.match(copy, new RegExp(`\\b${ns}`), `COPY must include ${ns} namespace`);
    }
  });

  test('[F1][T1] package.json, vitest.config.ts, and eslint.config.js support v2 testing & dependencies', () => {
    const pkg = readJsonSafe('package.json');
    assert.ok(pkg, 'package.json must be valid JSON');
    const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    for (const dep of ['vitest', 'jsdom', 'fake-indexeddb', 'jszip', '@capacitor/push-notifications']) {
      assert.ok(allDeps[dep], `Expected dependency ${dep} in package.json`);
    }
    assert.ok(existsSafe('vitest.config.ts'), 'vitest.config.ts must exist');
    const eslint = requireFile('eslint.config.js');
    assert.match(eslint, /android/, 'eslint.config.js ignores should include android');
  });

  // =========================================================================
  // F2: HomePage.tsx Polish (6 tests)
  // =========================================================================
  test('[F2][T1] HomePage.tsx imports primitives from @/design-system', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(home, /\bCard\b/);
  });

  test('[F2][T1] HomePage.tsx uses centralized COPY microcopy from @/copy', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /from\s+['"]@\/copy['"]/);
    assert.match(home, /\bCOPY\.home\b/);
  });

  test('[F2][T1] HomePage.tsx aligns daily_answers query with Supabase schema columns', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /daily_answers/);
    assert.match(home, /question_id|get_daily_question/);
  });

  test('[F2][T1] HomePage.tsx renders Days Together & Daily Question via themed design-system components', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /COPY\.home\.daysTogether|Days Together/);
    assert.match(home, /COPY\.home\.dailyQuestionTitle|Daily Question/);
    assert.match(home, /<Card\b/);
  });

  test('[F2][T1] HomePage.tsx uses Button or themed interactive controls with accessible touch targets', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /<Button\b/);
  });

  test('[F2][T1] App.tsx mounts HomePage at /home and redirects / to /home', () => {
    const app = requireFile('src/app/App.tsx');
    assert.match(app, /path="\/home"[\s\S]*?<HomePage/);
    assert.match(app, /path="\/"[\s\S]*?to="\/home"/);
  });

  // =========================================================================
  // F3: ChatPage.tsx Polish (6 tests)
  // =========================================================================
  test('[F3][T1] ChatPage.tsx imports @/design-system components including EmptyState & Skeleton', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(chat, /\bEmptyState\b/);
    assert.match(chat, /\bSkeleton\b/);
  });

  test('[F3][T1] ChatPage.tsx uses COPY microcopy from @/copy', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /from\s+['"]@\/copy['"]/);
    assert.match(chat, /\bCOPY\.chat\b/);
  });

  test('[F3][T1] ChatPage.tsx renders <EmptyState> for empty message thread', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /<EmptyState\b/);
    assert.match(chat, /COPY\.chat\.emptyTitle/);
  });

  test('[F3][T1] ChatPage.tsx renders <Skeleton> loader state', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /<Skeleton\b/);
  });

  test('[F3][T1] ChatPage.tsx uses themed surfaces/inputs compatible with Dark and Warm Cream', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /COPY\.chat\.inputPlaceholder/);
    assert.match(chat, /glass/);
  });

  test('[F3][T1] App.tsx routes /chats to ChatPage and BottomNav links /chats with unread badge', () => {
    const app = requireFile('src/app/App.tsx');
    const nav = requireFile('src/components/BottomNav.tsx');
    assert.match(app, /path="\/chats"[\s\S]*?<ChatPage/);
    assert.match(nav, /path:\s*['"]\/chats['"]/);
    assert.match(nav, /unreadChats/);
  });

  // =========================================================================
  // F4: CallsPage.tsx & ActiveCallOverlay.tsx Polish (6 tests)
  // =========================================================================
  test('[F4][T1] CallsPage.tsx imports primitives from @/design-system', () => {
    const calls = requireFile('src/features/calls/CallsPage.tsx');
    assert.match(calls, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(calls, /\bCard\b|\bButton\b|\bEmptyState\b/);
  });

  test('[F4][T1] CallsPage.tsx uses COPY.calls microcopy', () => {
    const calls = requireFile('src/features/calls/CallsPage.tsx');
    assert.match(calls, /from\s+['"]@\/copy['"]/);
    assert.match(calls, /\bCOPY\.calls\b/);
  });

  test('[F4][T1] CallsPage.tsx renders <EmptyState> when call history is empty', () => {
    const calls = requireFile('src/features/calls/CallsPage.tsx');
    assert.match(calls, /<EmptyState\b/);
    assert.match(calls, /COPY\.calls\.emptyTitle/);
  });

  test('[F4][T1] ActiveCallOverlay.tsx imports @/design-system primitives', () => {
    const overlay = requireFile('src/features/calls/ActiveCallOverlay.tsx');
    assert.match(overlay, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(overlay, /\bButton\b|\bCard\b/);
  });

  test('[F4][T1] ActiveCallOverlay.tsx uses COPY.calls microcopy', () => {
    const overlay = requireFile('src/features/calls/ActiveCallOverlay.tsx');
    assert.match(overlay, /from\s+['"]@\/copy['"]/);
    assert.match(overlay, /\bCOPY\.calls\b/);
  });

  test('[F4][T1] App.tsx mounts CallsPage at /calls and ActiveCallOverlay globally', () => {
    const app = requireFile('src/app/App.tsx');
    assert.match(app, /path="\/calls"[\s\S]*?<CallsPage/);
    assert.match(app, /<ActiveCallOverlay\b/);
  });

  // =========================================================================
  // F5: GalleryPage.tsx Polish (6 tests)
  // =========================================================================
  test('[F5][T1] GalleryPage.tsx imports @/design-system primitives including EmptyState', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(gallery, /\bEmptyState\b/);
  });

  test('[F5][T1] GalleryPage.tsx imports and uses COPY.memories', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /from\s+['"]@\/copy['"]/);
    assert.match(gallery, /\bCOPY\.memories\b/);
  });

  test('[F5][T1] GalleryPage.tsx renders Photo of the Day hero section', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /COPY\.memories\.photoOfTheDay|Photo of the Day/);
  });

  test('[F5][T1] GalleryPage.tsx renders <EmptyState> when gallery items are empty', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /<EmptyState\b/);
    assert.match(gallery, /COPY\.memories\.emptyTitle/);
  });

  test('[F5][T1] GalleryPage.tsx uses Card or Button primitives from @/design-system', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /<Card\b|<Button\b/);
  });

  test('[F5][T1] App.tsx and BottomNav.tsx wire /gallery and /memories routes', () => {
    const app = requireFile('src/app/App.tsx');
    const nav = requireFile('src/components/BottomNav.tsx');
    assert.match(app, /path="\/gallery"[\s\S]*?<GalleryPage/);
    assert.match(app, /path="\/memories"[\s\S]*?to="\/gallery"/);
    assert.match(nav, /path:\s*['"]\/gallery['"]/);
  });

  // =========================================================================
  // F6: JournalPage.tsx Polish (6 tests)
  // =========================================================================
  test('[F6][T1] JournalPage.tsx imports @/design-system primitives including EmptyState', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(journal, /\bEmptyState\b/);
  });

  test('[F6][T1] JournalPage.tsx imports and uses COPY.us', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /from\s+['"]@\/copy['"]/);
    assert.match(journal, /\bCOPY\.us\b/);
  });

  test('[F6][T1] JournalPage.tsx applies .font-serif-love styling to headings and/or entries', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /font-serif-love/);
  });

  test('[F6][T1] JournalPage.tsx renders <EmptyState> when journal entries are empty', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /<EmptyState\b/);
    assert.match(journal, /COPY\.us\.emptyJournal/);
  });

  test('[F6][T1] JournalPage.tsx uses Card/Button/Input design-system components', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /<Card\b/);
    assert.match(journal, /<Button\b/);
  });

  test('[F6][T1] App.tsx routes /journal and BottomNav maps /journal under Us tab', () => {
    const app = requireFile('src/app/App.tsx');
    const nav = requireFile('src/components/BottomNav.tsx');
    assert.match(app, /path="\/journal"[\s\S]*?<JournalPage/);
    assert.match(nav, /pathname === ['"]\/journal['"]/);
  });

  // =========================================================================
  // F7: BucketListPage.tsx, CountdownsPage.tsx & UsHubPage.tsx Polish (6 tests)
  // =========================================================================
  test('[F7][T1] BucketListPage.tsx imports @/design-system and COPY.us', () => {
    const bucket = requireFile('src/features/couple/BucketListPage.tsx');
    assert.match(bucket, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(bucket, /from\s+['"]@\/copy['"]/);
    assert.match(bucket, /\bCOPY\.us\b/);
  });

  test('[F7][T1] BucketListPage.tsx renders <EmptyState> for empty bucket list', () => {
    const bucket = requireFile('src/features/couple/BucketListPage.tsx');
    assert.match(bucket, /<EmptyState\b/);
    assert.match(bucket, /COPY\.us\.emptyBucketList/);
  });

  test('[F7][T1] CountdownsPage.tsx imports @/design-system and COPY.us', () => {
    const cd = requireFile('src/features/couple/CountdownsPage.tsx');
    assert.match(cd, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(cd, /from\s+['"]@\/copy['"]/);
    assert.match(cd, /\bCOPY\.us\b/);
  });

  test('[F7][T1] CountdownsPage.tsx renders <EmptyState> for empty countdowns', () => {
    const cd = requireFile('src/features/couple/CountdownsPage.tsx');
    assert.match(cd, /<EmptyState\b/);
    assert.match(cd, /COPY\.us\.emptyCountdowns/);
  });

  test('[F7][T1] UsHubPage.tsx aligns localStorage keys (targetAt / doneAt) with CountdownsPage and BucketListPage', () => {
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    assert.match(hub, /from\s+['"]@\/design-system/);
    assert.match(hub, /from\s+['"]@\/copy['"]/);
    assert.match(hub, /targetAt/, 'UsHubPage must read targetAt matching CountdownsPage');
    assert.match(hub, /doneAt/, 'UsHubPage must read doneAt matching BucketListPage');
  });

  test('[F7][T1] App.tsx and BottomNav.tsx wire /us, /countdowns, and /bucket-list', () => {
    const app = requireFile('src/app/App.tsx');
    const nav = requireFile('src/components/BottomNav.tsx');
    assert.match(app, /path="\/us"[\s\S]*?<UsHubPage/);
    assert.match(app, /path="\/countdowns"[\s\S]*?<CountdownsPage/);
    assert.match(app, /path="\/bucket-list"[\s\S]*?<BucketListPage/);
    assert.match(nav, /pathname === ['"]\/countdowns['"]/);
    assert.match(nav, /pathname === ['"]\/bucket-list['"]/);
  });

  // =========================================================================
  // F8: SecuritySettings.tsx Polish (6 tests)
  // =========================================================================
  test('[F8][T1] SecuritySettings.tsx imports @/design-system components (Card, Button, Input)', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.match(sec, /from\s+['"]@\/design-system['"]|from\s+['"]@\/design-system\//);
    assert.match(sec, /\bCard\b/);
    assert.match(sec, /\bButton\b/);
    assert.match(sec, /\bInput\b/);
  });

  test('[F8][T1] SecuritySettings.tsx imports and uses COPY from @/copy', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.match(sec, /from\s+['"]@\/copy['"]/);
    assert.match(sec, /\bCOPY\b/);
  });

  test('[F8][T1] SecuritySettings.tsx enforces 6-digit PIN format', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.match(sec, /\\d\{6\}|6-digit/);
    assert.match(sec, /maxLength=\{6\}/);
  });

  test('[F8][T1] src/copy.ts securityDesc reflects 6-digit PIN (not stale 4-digit PIN)', () => {
    const copy = requireFile('src/copy.ts');
    assert.match(copy, /securityDesc:\s*['"][^'"]*6-digit PIN[^'"]*['"]/);
    assert.doesNotMatch(copy, /securityDesc:\s*['"][^'"]*4-digit PIN[^'"]*['"]/);
  });

  test('[F8][T1] SecuritySettings.tsx uses theme-safe select/controls (no hard-coded bg-ink-800)', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.doesNotMatch(sec, /bg-ink-800/, 'Hardcoded bg-ink-800 breaks Warm Cream contrast');
  });

  test('[F8][T1] App.tsx and BottomNav.tsx wire /settings/security under More tab', () => {
    const app = requireFile('src/app/App.tsx');
    const nav = requireFile('src/components/BottomNav.tsx');
    assert.match(app, /path="\/settings\/security"[\s\S]*?<SecuritySettings/);
    assert.match(nav, /pathname === ['"]\/settings\/security['"]/);
  });
});
