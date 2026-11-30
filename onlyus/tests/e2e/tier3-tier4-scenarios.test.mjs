import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_APP_ROOT,
  ONLYUS_ROOT,
  REPO_ROOT,
  analyzeMigrationSql,
  existsSafe,
  findFilesContaining,
  isValidGifBuffer,
  listFilesSafe,
  parseManifestComponents,
  readBufferSafe,
  readJsonSafe,
  readTextSafe,
  resolveAndroidClassFile,
  resolveXmlResource,
  validateRemoteViewsLayout,
} from './helpers/contract.mjs';

const requireFile = (relPath, base = ONLYUS_ROOT) => {
  const text = readTextSafe(relPath, base);
  assert.notEqual(text, null, `Expected file to exist: ${relPath}`);
  return text;
};

const getMigration0007Files = () =>
  listFilesSafe('supabase/migrations', (_full, name) => /^0007_.*\.sql$/.test(name));

describe('Tier 3 (Pairwise Cross-Feature) & Tier 4 (End-to-End Release Scenarios)', () => {
  // =========================================================================
  // Tier 3: Pairwise Cross-Feature Combinations (24 tests >= 22)
  // =========================================================================
  test('[T3][F1xF2] Warm Cream CSS tokens + HomePage design-system & COPY alignment', () => {
    const css = requireFile('src/styles/index.css');
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(css, /\[data-theme="cream"\]\s+\.text-white\\\/40/);
    assert.match(home, /@\/design-system/);
    assert.match(home, /COPY\.home/);
  });

  test('[T3][F1xF3] Design System Skeleton/EmptyState + ChatPage loading & empty boundaries', () => {
    const barrel = requireFile('src/design-system/index.ts');
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(barrel, /EmptyState/);
    assert.match(barrel, /Skeleton/);
    assert.match(chat, /<EmptyState\b/);
    assert.match(chat, /<Skeleton\b/);
  });

  test('[T3][F1xF4] Design System Card/Button/EmptyState + CallsPage & ActiveCallOverlay COPY alignment', () => {
    const calls = requireFile('src/features/calls/CallsPage.tsx');
    const overlay = requireFile('src/features/calls/ActiveCallOverlay.tsx');
    assert.match(calls, /@\/design-system/);
    assert.match(calls, /COPY\.calls/);
    assert.match(overlay, /@\/design-system/);
    assert.match(overlay, /COPY\.calls/);
  });

  test('[T3][F1xF5] Warm Cream theme + GalleryPage Photo of the Day & EmptyState', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /@\/design-system/);
    assert.match(gallery, /COPY\.memories\.photoOfTheDay/);
    assert.match(gallery, /<EmptyState\b/);
  });

  test('[T3][F1xF6] .font-serif-love typography token + JournalPage EmptyState & COPY.us', () => {
    const css = requireFile('src/styles/index.css');
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(css, /\.font-serif-love\b/);
    assert.match(journal, /font-serif-love/);
    assert.match(journal, /<EmptyState\b/);
    assert.match(journal, /COPY\.us/);
  });

  test('[T3][F2xF7] UsHubPage key alignment (targetAt/doneAt) + BucketList & Countdowns localStorage contract', () => {
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    const bucket = requireFile('src/features/couple/BucketListPage.tsx');
    const cd = requireFile('src/features/couple/CountdownsPage.tsx');
    assert.match(bucket, /onlyus\.bucket\.v1/);
    assert.match(cd, /onlyus\.countdowns\.v1/);
    assert.match(hub, /targetAt/);
    assert.match(hub, /doneAt/);
  });

  test('[T3][F1xF8] 6-digit PIN SecuritySettings + COPY.more.securityDesc & Input/Button', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    const copy = requireFile('src/copy.ts');
    assert.match(sec, /<Input\b/);
    assert.match(sec, /<Button\b/);
    assert.match(copy, /securityDesc:\s*['"][^'"]*6-digit PIN/);
  });

  test('[T3][F3xF9] ChatPage visible outbox states + COPY.outbox + store retryOutboxMessage', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    const store = requireFile('src/stores/useAppStore.ts');
    assert.match(chat, /COPY\.outbox\.queued/);
    assert.match(chat, /COPY\.outbox\.sending/);
    assert.match(chat, /COPY\.outbox\.sent/);
    assert.match(chat, /COPY\.outbox\.failed/);
    assert.match(store, /retryOutboxMessage/);
  });

  test('[T3][F9xF10] Message client_id parity + IndexedDB outbox queue + chatSync upload', () => {
    const models = requireFile('src/types/models.ts');
    const outbox = requireFile('src/features/chat/outbox.ts');
    const store = requireFile('src/stores/useAppStore.ts');
    assert.match(models, /outbox_status\??:/);
    assert.match(outbox, /onlyus-chat-db/);
    assert.match(store, /enqueueOutbox/);
    assert.match(store, /flushOutbox/);
  });

  test('[T3][F10xF11] Offline message recovery + FCM push registration & send-push dispatch', () => {
    const bridge = requireFile('src/features/native/capacitorBridge.ts');
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(bridge, /PushNotifications/);
    assert.match(fn, /fcm_token/);
  });

  test('[T3][F11xF12] JS registerAndroidFcmPush + Supabase push_subscriptions (fcm) + Native FirebaseMessagingService', () => {
    const app = requireFile('src/app/App.tsx');
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    assert.match(app, /registerAndroidFcmPush/);
    assert.match(app, /provider:\s*['"]fcm['"]/);
    assert.ok(fcmSvc && resolveAndroidClassFile(fcmSvc.attrs['android:name']));
  });

  test('[T3][F12xF15] Native FCM background wakeup + AppWidgetProvider refresh contract', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    const widget = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(fcmSvc, 'Expected FCM service');
    assert.ok(widget, 'Expected Widget receiver');
    const fcmSrc = resolveAndroidClassFile(fcmSvc.attrs['android:name']);
    const widgetSrc = resolveAndroidClassFile(widget.attrs['android:name']);
    assert.ok(fcmSrc && widgetSrc);
    assert.match(widgetSrc.content, /onlyus_widget_state/);
  });

  test('[T3][F13xF14] InputMethodService commitContent + Room DB GIF catalog + valid binary assets/gifs', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const ime = parsed.services.find((s) => s.actions.includes('android.view.InputMethod'));
    assert.ok(ime, 'Expected IME service');
    const imeSrc = resolveAndroidClassFile(ime.attrs['android:name']);
    assert.ok(imeSrc && /commitContent/.test(imeSrc.content));
    const gifs = listFilesSafe('android/app/src/main/assets/gifs', (_f, n) => n.endsWith('.gif'));
    assert.ok(gifs.length >= 4 && gifs.every((g) => isValidGifBuffer(fs.readFileSync(g))));
  });

  test('[T3][F13xF22] IME FileProvider path config + com.onlyus.app package & AndroidManifest grantUriPermissions', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fp = parsed.providers.find((p) => /FileProvider/.test(p.attrs['android:name'] || ''));
    const pathsXml = requireFile('android/app/src/main/res/xml/file_paths.xml');
    assert.equal(fp?.attrs['android:grantUriPermissions'], 'true');
    assert.match(pathsXml, /<cache-path/);
    assert.match(pathsXml, /<files-path/);
  });

  test('[T3][F15xF17] Missing You button ping + widgetBridge onlyus_widget_state sync', () => {
    const bridge = requireFile('src/services/widgetBridge.ts');
    const missMatches = findFilesContaining('src', /miss_you/, /\.(ts|tsx)$/);
    assert.match(bridge, /lastMissingYouAt/);
    assert.ok(missMatches.some((m) => /widgetBridge|syncWidget|onlyus_widget_state/i.test(m.content)));
  });

  test('[T3][F11xF16] Date Planner UI & persistence + additive 0007_*.sql schema with RLS', () => {
    const planner = findFilesContaining('src/features', /DatePlanner|date_plans/i, /\.tsx$/);
    const m0007 = getMigration0007Files();
    assert.ok(planner.length >= 1, 'Expected DatePlanner TSX');
    assert.ok(m0007.length >= 1, 'Expected 0007_*.sql');
    const sqlReport = analyzeMigrationSql(fs.readFileSync(m0007[0], 'utf8'));
    assert.equal(sqlReport.ok, true);
  });

  test('[T3][F11xF18] Shared Notes UI + additive 0007_*.sql / 0004 shared_notes RLS alignment', () => {
    const notes = findFilesContaining('src/features', /SharedNotes|shared_notes/i, /\.tsx$/);
    const m0004 = requireFile('supabase/migrations/0004_phase4_calls_memories_couple.sql');
    assert.ok(notes.length >= 1, 'Expected SharedNotes TSX');
    assert.match(m0004, /create table if not exists public\.shared_notes/i);
  });

  test('[T3][F5xF19] GalleryPage Photo of the Day + On This Day throwback section', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /COPY\.memories\.photoOfTheDay/);
    assert.match(gallery, /COPY\.memories\.onThisDay/);
  });

  test('[T3][F16xF18] UsHubPage & App.tsx navigate cleanly to both Date Planner and Shared Notes', () => {
    const app = requireFile('src/app/App.tsx');
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    assert.match(app, /DatePlanner/);
    assert.match(app, /SharedNotes/);
    assert.match(hub, /\/dates|\/date-planner|\/calendar/);
    assert.match(hub, /\/notes|\/shared-notes/);
  });

  test('[T3][F18xF20] Shared Notes & Date Planner data included in Backup & Export ZIP manifest', () => {
    const svc = requireFile('src/services/backupExport.ts');
    assert.match(svc, /shared_notes|notes|onlyus\.notes/i);
    assert.match(svc, /date_plans|dates|onlyus\.dates/i);
    assert.match(svc, /generateAsync/);
  });

  test('[T3][F20xF21] MorePage integrates Backup & Export, What\'s New sheet, and Feature Tour', () => {
    const more = requireFile('src/features/settings/MorePage.tsx');
    assert.match(more, /backupExport|exportCoupleBackup/i);
    assert.match(more, /WhatsNew|whatsNew/i);
    assert.match(more, /FeatureTour|featureTour/i);
  });

  test('[T3][F1xF21] What\'s New & Feature Tour use @/design-system Sheet & Button and centralized COPY', () => {
    const files = listFilesSafe('src/features', (_f, name) => /(?:WhatsNew|FeatureTour).*\.tsx$/i.test(name));
    assert.ok(files.length >= 2, 'Expected both WhatsNew and FeatureTour TSX component files');
    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      assert.match(content, /@\/design-system/, `${path.basename(filePath)} must import @/design-system`);
      assert.match(content, /<Sheet\b/, `${path.basename(filePath)} must render <Sheet>`);
    }
  });

  test('[T3][F12xF22] Android Gradle version 2.0.0/20 + google-services.json + release.keystore signing config', () => {
    const gradle = requireFile('android/app/build.gradle');
    const gs = readJsonSafe('android/app/google-services.json');
    assert.match(gradle, /versionCode\s+20\b/);
    assert.match(gradle, /versionName\s+["']2\.0\.0["']/);
    assert.match(gradle, /signingConfigs\s*\{[\s\S]*?release\s*\{/);
    assert.equal(gs?.project_info?.project_id, 'onlyus-2026');
    assert.ok(existsSafe('android/app/release.keystore'));
  });

  test('[T3][F11xF22] Only additive 0007_*.sql added on top of intact 0001–0006 + Privacy guards in send-push', () => {
    const m0007 = getMigration0007Files();
    assert.ok(m0007.length >= 1, 'Expected 0007_*.sql');
    const report = analyzeMigrationSql(fs.readFileSync(m0007[0], 'utf8'));
    assert.equal(report.ok, true);
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(fn, /hide_previews/);
    assert.match(fn, /muted_until/);
  });

  // =========================================================================
  // Tier 4: Real-World End-to-End Application & Release Scenarios (11 tests)
  // =========================================================================
  test('[T4][Scenario 1] Warm Cream Theme Couple Evening (Tokens -> Theme Resolution -> Journal .font-serif-love -> Gallery Hero & On This Day)', () => {
    const tokens = requireFile('src/design-system/tokens.ts');
    const css = requireFile('src/styles/index.css');
    const app = requireFile('src/app/App.tsx');
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');

    assert.match(tokens, /'cream'/);
    assert.match(css, /\[data-theme="cream"\]/);
    assert.match(app, /setAttribute\(['"]data-theme['"]/);
    assert.match(journal, /font-serif-love/);
    assert.match(gallery, /COPY\.memories\.photoOfTheDay/);
    assert.match(gallery, /COPY\.memories\.onThisDay/);
  });

  test('[T4][Scenario 2] Offline-to-Online Chat & Media Outbox Recovery (queued -> failed, tap to retry -> sending -> sent + dedup)', () => {
    const copy = requireFile('src/copy.ts');
    const models = requireFile('src/types/models.ts');
    const outbox = requireFile('src/features/chat/outbox.ts');
    const store = requireFile('src/stores/useAppStore.ts');
    const chat = requireFile('src/features/chat/ChatPage.tsx');

    assert.match(copy, /outbox:\s*\{[\s\S]*?failed:\s*['"][^'"]*tap to retry/i);
    assert.match(models, /outbox_status\??:/);
    assert.match(outbox, /onlyus-chat-db/);
    assert.match(outbox, /flushOutbox/);
    assert.match(store, /retryOutboxMessage/);
    assert.match(chat, /COPY\.outbox\.queued/);
    assert.match(chat, /COPY\.outbox\.failed/);
  });

  test('[T4][Scenario 3] Missing You Ping -> FCM Push Notification -> Android Native Wakeup -> Home Screen Widget Sync', () => {
    const missMatches = findFilesContaining('src', /miss_you/, /\.(ts|tsx)$/);
    const bridge = requireFile('src/services/widgetBridge.ts');
    const fn = requireFile('supabase/functions/send-push/index.ts');
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);

    assert.ok(missMatches.length >= 1, 'Missing You logic present');
    assert.match(bridge, /onlyus_widget_state/);
    assert.match(fn, /fcm_token/);
    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    const widget = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(fcmSvc && resolveAndroidClassFile(fcmSvc.attrs['android:name']));
    assert.ok(widget && resolveAndroidClassFile(widget.attrs['android:name']));
  });

  test('[T4][Scenario 4] Offline Couple Keyboard GIF Selection -> Room DB Query -> FileProvider commitContent / Fallback', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const ime = parsed.services.find((s) => s.actions.includes('android.view.InputMethod'));
    assert.ok(ime, 'IME registered in manifest');
    const imeSrc = resolveAndroidClassFile(ime.attrs['android:name']);
    assert.ok(imeSrc, 'IME Kotlin class exists');
    assert.match(imeSrc.content, /commitContent/);
    assert.match(imeSrc.content, /commitText/);

    const dbFiles = findFilesContaining('android/app/src/main', /@Database/, /\.kt$/);
    const daoFiles = findFilesContaining('android/app/src/main', /@Dao/, /\.kt$/);
    assert.ok(dbFiles.length >= 1 && daoFiles.length >= 1, 'Room DB and DAO exist');

    const gifs = listFilesSafe('android/app/src/main/assets/gifs', (_f, n) => n.endsWith('.gif'));
    assert.ok(gifs.length >= 4 && gifs.every((g) => isValidGifBuffer(fs.readFileSync(g))));
  });

  test('[T4][Scenario 5] Date Planner + Shared Notes + Backup & Export ZIP Round-Trip Readiness', () => {
    const planner = findFilesContaining('src/features', /DatePlanner|date_plans/i, /\.tsx$/);
    const notes = findFilesContaining('src/features', /SharedNotes|shared_notes/i, /\.tsx$/);
    const backup = requireFile('src/services/backupExport.ts');
    const pkg = readJsonSafe('package.json');

    assert.ok(planner.length >= 1, 'Date Planner page exists');
    assert.ok(notes.length >= 1, 'Shared Notes page exists');
    assert.ok(pkg?.dependencies?.jszip || pkg?.devDependencies?.jszip, 'jszip installed');
    assert.match(backup, /new JSZip|JSZip/);
    assert.match(backup, /generateAsync/);
  });

  test('[T4][Scenario 6] v2 Discovery Tour & Navigation Across All New & Polished Screens', () => {
    const app = requireFile('src/app/App.tsx');
    const nav = requireFile('src/components/BottomNav.tsx');
    const more = requireFile('src/features/settings/MorePage.tsx');
    const discovery = listFilesSafe('src/features', (_f, name) => /(?:WhatsNew|FeatureTour).*\.tsx$/i.test(name));

    for (const route of ['/home', '/chats', '/calls', '/gallery', '/us', '/more', '/journal', '/bucket-list', '/countdowns', '/settings/security']) {
      assert.ok(app.includes(`path="${route}"`), `Missing route ${route} in App.tsx`);
    }
    assert.match(app, /DatePlanner/);
    assert.match(app, /SharedNotes/);
    assert.match(nav, /TABS\s*=/);
    assert.match(more, /WhatsNew|whatsNew/i);
    assert.match(more, /FeatureTour|featureTour/i);
    assert.ok(discovery.length >= 2);
  });

  test('[T4][Scenario 7] Additive Supabase Schema & Privacy-Respecting FCM Dispatch (0007_*.sql + send-push)', () => {
    const m0007 = getMigration0007Files();
    assert.ok(m0007.length >= 1, 'Expected 0007_*.sql');
    for (const f of m0007) {
      const report = analyzeMigrationSql(fs.readFileSync(f, 'utf8'));
      assert.equal(report.ok, true, `Additive SQL check failed: ${JSON.stringify(report)}`);
    }
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(fn, /approved_users/);
    assert.match(fn, /hide_previews/);
    assert.match(fn, /muted_until/);
    assert.match(fn, /fcm_token/);
  });

  test('[T4][Scenario 8] Android Native Build, Manifest, Release Signing & Keystore Readiness', () => {
    const gradle = requireFile('android/app/build.gradle');
    const rootGradle = requireFile('android/build.gradle');
    const manifest = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifest);

    assert.match(rootGradle, /org\.jetbrains\.kotlin\.android|kotlin-gradle-plugin/);
    assert.match(rootGradle, /com\.google\.devtools\.ksp/);
    assert.match(gradle, /androidx\.room:room-runtime/);
    assert.match(gradle, /com\.google\.firebase:firebase-messaging/);
    assert.ok(existsSafe('android/app/release.keystore'));
    assert.ok(parsed.services.some((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT')));
    assert.ok(parsed.services.some((s) => s.actions.includes('android.view.InputMethod')));
    assert.ok(parsed.receivers.some((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE')));
  });

  test('[T4][Scenario 9] Full Web Build + cap sync android + versionCode 20 / 2.0.0 Alignment', () => {
    const pkg = readJsonSafe('package.json');
    const pubVer = readJsonSafe('public/version.json');
    const gradle = requireFile('android/app/build.gradle');
    const syncedVer = readJsonSafe('android/app/src/main/assets/public/version.json');
    const plugins = readJsonSafe('android/app/src/main/assets/capacitor.plugins.json');

    assert.equal(pkg?.version, '2.0.0');
    assert.equal(pubVer?.version, '2.0.0');
    assert.equal(pubVer?.versionCode, 20);
    assert.match(gradle, /versionCode\s+20\b/);
    assert.match(gradle, /versionName\s+["']2\.0\.0["']/);
    assert.equal(syncedVer?.version, '2.0.0');
    assert.equal(syncedVer?.versionCode, 20);
    assert.ok(Array.isArray(plugins) && plugins.some((p) => p.pkg === '@capacitor/push-notifications'));
  });

  test('[T4][Scenario 10] Security & Privacy End-to-End (6-digit PIN copy, RLS guards, FLAG_IMMUTABLE, exported="false")', () => {
    const copy = requireFile('src/copy.ts');
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    const manifest = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifest);

    assert.match(copy, /6-digit PIN/);
    assert.match(sec, /\\d\{6\}/);

    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    assert.equal(fcmSvc?.attrs['android:exported'], 'false');

    const widget = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    const widgetSrc = widget ? resolveAndroidClassFile(widget.attrs['android:name']) : null;
    assert.ok(widgetSrc && /PendingIntent\.FLAG_IMMUTABLE/.test(widgetSrc.content));

    const m0007 = getMigration0007Files();
    assert.ok(m0007.length >= 1);
    assert.equal(analyzeMigrationSql(fs.readFileSync(m0007[0], 'utf8')).tablesWithoutRls.length, 0);
  });

  test('[T4][Scenario 11] Full v2 Production Release Acceptance Gate (All R1–R6 Artifacts Present & Valid)', () => {
    // R1: Design System + 10 polished screens
    for (const screen of [
      'src/features/couple/HomePage.tsx',
      'src/features/chat/ChatPage.tsx',
      'src/features/calls/CallsPage.tsx',
      'src/features/calls/ActiveCallOverlay.tsx',
      'src/features/gallery/GalleryPage.tsx',
      'src/features/couple/JournalPage.tsx',
      'src/features/couple/BucketListPage.tsx',
      'src/features/couple/CountdownsPage.tsx',
      'src/features/couple/UsHubPage.tsx',
      'src/features/settings/SecuritySettings.tsx',
    ]) {
      const text = requireFile(screen);
      assert.match(text, /@\/design-system/, `${screen} must adopt @/design-system`);
      assert.match(text, /@\/copy/, `${screen} must adopt @/copy`);
    }

    // R2: Outbox + FCM + 0007
    assert.match(requireFile('src/stores/useAppStore.ts'), /retryOutboxMessage/);
    assert.ok(getMigration0007Files().length >= 1);

    // R3: IME + Room + >=4 valid GIFs
    const gifs = listFilesSafe('android/app/src/main/assets/gifs', (_f, n) => n.endsWith('.gif'));
    assert.ok(gifs.length >= 4 && gifs.every((g) => isValidGifBuffer(fs.readFileSync(g))));

    // R4: Couple features + Widgets + ZIP export
    assert.ok(existsSafe('src/services/backupExport.ts'));
    assert.ok(existsSafe('src/services/widgetBridge.ts'));

    // R5/R6: Discovery + Version 2.0.0 + Remote repo workflow
    assert.equal(readJsonSafe('package.json')?.version, '2.0.0');
    const workflows = listFilesSafe('.github/workflows', (_f, n) => /\.ya?ml$/.test(n), REPO_ROOT);
    assert.ok(workflows.length >= 1);
    assert.ok(fs.existsSync(path.join(ANDROID_APP_ROOT, 'release.keystore')));
  });
});
