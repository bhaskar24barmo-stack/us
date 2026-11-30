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

describe('Tier 1 — Reliable Messaging, Android Native, Couple Features & Release (F9–F22)', () => {
  // =========================================================================
  // F9: Chat Outbox Visible States (5 tests)
  // =========================================================================
  test('[F9][T1] COPY.outbox defines queued, sending, sent, and failed tap-to-retry labels', () => {
    const copy = requireFile('src/copy.ts');
    assert.match(copy, /outbox:\s*\{[\s\S]*?queued:/);
    assert.match(copy, /outbox:\s*\{[\s\S]*?sending:/);
    assert.match(copy, /outbox:\s*\{[\s\S]*?sent:/);
    assert.match(copy, /outbox:\s*\{[\s\S]*?failed:\s*['"][^'"]*failed[^'"]*tap to retry[^'"]*['"]/i);
  });

  test('[F9][T1] Message model includes outbox_status union (queued | sending | sent | failed)', () => {
    const models = requireFile('src/types/models.ts');
    assert.match(
      models,
      /outbox_status\??:\s*['"]queued['"]\s*\|\s*['"]sending['"]\s*\|\s*['"]sent['"]\s*\|\s*['"]failed['"]/
    );
  });

  test('[F9][T1] ChatPage.tsx renders all four outbox states via COPY.outbox', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /outbox_status/);
    assert.match(chat, /COPY\.outbox\.queued/);
    assert.match(chat, /COPY\.outbox\.sending/);
    assert.match(chat, /COPY\.outbox\.sent/);
    assert.match(chat, /COPY\.outbox\.failed/);
  });

  test('[F9][T1] ChatPage.tsx wires tap-to-retry handler to store retryOutboxMessage', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /retryOutboxMessage/);
  });

  test('[F9][T1] useAppStore exposes retryOutboxMessage(clientId) action', () => {
    const store = requireFile('src/stores/useAppStore.ts');
    assert.match(store, /retryOutboxMessage\s*:/);
    assert.match(store, /retryOutboxMessage\s*\(/);
  });

  // =========================================================================
  // F10: IndexedDB Offline Retry Queue (6 tests)
  // =========================================================================
  test('[F10][T1] outbox.ts uses IndexedDB database onlyus-chat-db and object store outbox', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    assert.match(outbox, /onlyus-chat-db/);
    assert.match(outbox, /['"]outbox['"]/);
    assert.match(outbox, /keyPath:\s*['"]client_id['"]/);
  });

  test('[F10][T1] outbox.ts exports enqueueOutbox, getOutboxItems, updateOutboxItem, removeOutboxItem, flushOutbox', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    for (const fn of ['enqueueOutbox', 'getOutboxItems', 'updateOutboxItem', 'removeOutboxItem', 'flushOutbox']) {
      assert.match(outbox, new RegExp(`export\\s+(?:async\\s+)?function\\s+${fn}\\b`));
    }
  });

  test('[F10][T1] OutboxItem & Message share unified client_id contract in store & outbox', () => {
    const models = requireFile('src/types/models.ts');
    const store = requireFile('src/stores/useAppStore.ts');
    assert.match(models, /interface Message\s*\{[\s\S]*?client_id:\s*string/);
    assert.match(models, /interface OutboxItem\s*\{[\s\S]*?client_id:\s*string/);
    assert.match(store, /enqueueOutbox/);
    assert.match(store, /client_id/);
  });

  test('[F10][T1] Offline media blob queuing is supported in OutboxItem / outbox.ts / chatSync', () => {
    const models = requireFile('src/types/models.ts');
    const outbox = requireFile('src/features/chat/outbox.ts');
    const chatSync = requireFile('src/services/chatSync.ts');
    const combined = `${models}\n${outbox}\n${chatSync}`;
    assert.match(combined, /mediaBlob|media_blob|Blob/);
  });

  test('[F10][T1] outbox.ts implements retry/backoff tracking (attempts & nextRetryAt/backoff)', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    const models = requireFile('src/types/models.ts');
    assert.match(outbox, /attempts/);
    assert.match(`${outbox}\n${models}`, /backoff|nextRetryAt|next_retry_at|retryDelay|Math\.pow|2\s*\*\*/i);
  });

  test('[F10][T1] Unit test suite exists for outbox offline retry queue', () => {
    const hasOutboxUnit =
      existsSafe('tests/unit/outbox.test.ts') ||
      findFilesContaining('tests', /onlyus-chat-db|flushOutbox/, /\.test\.(ts|tsx|mjs)$/).length > 0;
    assert.ok(hasOutboxUnit, 'Expected outbox unit test coverage');
  });

  // =========================================================================
  // F11: FCM JS Bridge & Additive Backend (6 tests)
  // =========================================================================
  test('[F11][T1] @capacitor/push-notifications is declared in package.json dependencies', () => {
    const pkg = readJsonSafe('package.json');
    assert.ok(pkg?.dependencies?.['@capacitor/push-notifications'], 'Missing @capacitor/push-notifications dependency');
  });

  test('[F11][T1] capacitorBridge.ts wires real PushNotifications registration in registerAndroidFcmPush', () => {
    const bridge = requireFile('src/features/native/capacitorBridge.ts');
    assert.match(bridge, /@capacitor\/push-notifications/);
    assert.match(bridge, /PushNotifications\.register|requestPermissions/);
    assert.doesNotMatch(
      bridge,
      /registerAndroidFcmPush\([^)]*\)[^{]*\{\s*return false;\s*\}/,
      'registerAndroidFcmPush must not be a bare return false stub'
    );
  });

  test('[F11][T1] App.tsx invokes initNativeShell and registerAndroidFcmPush on startup', () => {
    const app = requireFile('src/app/App.tsx');
    assert.match(app, /initNativeShell/);
    assert.match(app, /registerAndroidFcmPush/);
    assert.match(app, /push_subscriptions/);
    assert.match(app, /provider:\s*['"]fcm['"]/);
  });

  test('[F11][T1] supabase/migrations/0007_*.sql exists and passes strict additive-only SQL analysis', () => {
    const files = getMigration0007Files();
    assert.ok(files.length >= 1, 'Expected supabase/migrations/0007_*.sql to exist');
    for (const f of files) {
      const sql = fs.readFileSync(f, 'utf8');
      const report = analyzeMigrationSql(sql);
      assert.equal(report.destructiveFindings.length, 0, `Destructive SQL in ${path.basename(f)}: ${report.destructiveFindings.join('; ')}`);
      assert.equal(report.unpairedDrops.length, 0, `Unpaired DROP in ${path.basename(f)}: ${report.unpairedDrops.join('; ')}`);
      assert.equal(report.missingGuards.length, 0, `Missing IF NOT EXISTS guard in ${path.basename(f)}: ${report.missingGuards.join('; ')}`);
    }
  });

  test('[F11][T1] Any new tables in 0007_*.sql enable RLS and define policies', () => {
    const files = getMigration0007Files();
    assert.ok(files.length >= 1, 'Expected 0007_*.sql');
    for (const f of files) {
      const report = analyzeMigrationSql(fs.readFileSync(f, 'utf8'));
      assert.equal(report.tablesWithoutRls.length, 0, `Tables missing RLS: ${report.tablesWithoutRls.join(', ')}`);
      assert.equal(report.tablesWithoutPolicies.length, 0, `Tables missing policies: ${report.tablesWithoutPolicies.join(', ')}`);
    }
  });

  test('[F11][T1] supabase/functions/send-push/index.ts dispatches FCM HTTP v1 using fcm_token & provider = fcm', () => {
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(fn, /fcm_token/);
    assert.match(fn, /provider/);
    assert.match(fn, /fcm\.googleapis\.com\/v1|FCM_SERVICE_ACCOUNT_JSON/);
  });

  // =========================================================================
  // F12: Android Toolchain & Native FCM Wakeups (6 tests)
  // =========================================================================
  test('[F12][T1] android/app/google-services.json (when present) matches project onlyus-2026 and com.onlyus.app', () => {
    const gs = readJsonSafe('android/app/google-services.json');
    assert.ok(gs, 'Expected local android/app/google-services.json to exist for local FCM verification');
    assert.equal(gs.project_info?.project_id, 'onlyus-2026');
    const clientPkg = gs.client?.[0]?.client_info?.android_client_info?.package_name;
    assert.equal(clientPkg, 'com.onlyus.app');
  });

  test('[F12][T1] Android Gradle files configure Kotlin, KSP, google-services, and firebase-messaging', () => {
    const rootGradle = requireFile('android/build.gradle');
    const appGradle = requireFile('android/app/build.gradle');
    assert.match(rootGradle, /com\.google\.gms:google-services/);
    assert.match(rootGradle, /org\.jetbrains\.kotlin\.android|kotlin-gradle-plugin/);
    assert.match(rootGradle, /com\.google\.devtools\.ksp/);
    assert.match(appGradle, /kotlin-android|org\.jetbrains\.kotlin\.android/);
    assert.match(appGradle, /com\.google\.firebase:firebase-messaging/);
  });

  test('[F12][T1] AndroidManifest.xml declares POST_NOTIFICATIONS & WAKE_LOCK permissions', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    assert.ok(parsed.permissions.includes('android.permission.POST_NOTIFICATIONS'));
    assert.ok(parsed.permissions.includes('android.permission.WAKE_LOCK'));
  });

  test('[F12][T1] AndroidManifest.xml registers a MESSAGING_EVENT service resolving to a real Kotlin/Java class', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    assert.ok(fcmSvc, 'Expected <service> with com.google.firebase.MESSAGING_EVENT in AndroidManifest.xml');
    const resolved = resolveAndroidClassFile(fcmSvc.attrs['android:name']);
    assert.ok(resolved, `Could not resolve Kotlin/Java file for ${fcmSvc.attrs['android:name']}`);
    assert.match(resolved.content, /FirebaseMessagingService/);
    assert.match(resolved.content, /override\s+fun\s+onMessageReceived|public\s+void\s+onMessageReceived/);
    assert.match(resolved.content, /override\s+fun\s+onNewToken|public\s+void\s+onNewToken/);
  });

  test('[F12][T1] FirebaseMessagingService posts notification/channels & handles background data wakeups', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    assert.ok(fcmSvc, 'Expected MESSAGING_EVENT service');
    const resolved = resolveAndroidClassFile(fcmSvc.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved FCM service source');
    assert.match(resolved.content, /NotificationManager|NotificationChannel|NotificationCompat/);
    assert.match(resolved.content, /remoteMessage\.data|message\.data/);
  });

  test('[F12][T1] Capacitor push-notifications is synced or declared in capacitor config/plugins', () => {
    const appGradle = requireFile('android/app/capacitor.build.gradle');
    const pluginsJson = readJsonSafe('android/app/src/main/assets/capacitor.plugins.json');
    assert.match(appGradle, /capacitor-push-notifications/, 'Run npx cap sync android after installing @capacitor/push-notifications');
    assert.ok(
      Array.isArray(pluginsJson) && pluginsJson.some((p) => p.pkg === '@capacitor/push-notifications'),
      'capacitor.plugins.json must include @capacitor/push-notifications'
    );
  });

  // =========================================================================
  // F13: Couple Keyboard (InputMethodService) (6 tests)
  // =========================================================================
  test('[F13][T1] AndroidManifest.xml registers an InputMethodService with BIND_INPUT_METHOD & android.view.im meta-data', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const imeSvc = parsed.services.find(
      (s) =>
        s.attrs['android:permission'] === 'android.permission.BIND_INPUT_METHOD' &&
        s.actions.includes('android.view.InputMethod')
    );
    assert.ok(imeSvc, 'Expected <service> with BIND_INPUT_METHOD and android.view.InputMethod action');
    const imMeta = imeSvc.metaData.find((m) => m['android:name'] === 'android.view.im');
    assert.ok(imMeta && imMeta['android:resource'], 'Expected <meta-data android:name="android.view.im" android:resource="@xml/..."/>');
  });

  test('[F13][T1] IME @xml configuration exists and declares <input-method>', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const imeSvc = parsed.services.find((s) => s.actions.includes('android.view.InputMethod'));
    assert.ok(imeSvc, 'Expected IME service in manifest');
    const imMeta = imeSvc.metaData.find((m) => m['android:name'] === 'android.view.im');
    const xmlRes = resolveXmlResource(imMeta?.['android:resource']);
    assert.ok(xmlRes, `Missing XML resource ${imMeta?.['android:resource']}`);
    assert.match(xmlRes.content, /<input-method\b/);
  });

  test('[F13][T1] Resolved Kotlin IME class extends InputMethodService and implements onCreateInputView', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const imeSvc = parsed.services.find((s) => s.actions.includes('android.view.InputMethod'));
    assert.ok(imeSvc, 'Expected IME service in manifest');
    const resolved = resolveAndroidClassFile(imeSvc.attrs['android:name']);
    assert.ok(resolved, `Could not resolve Kotlin class for ${imeSvc.attrs['android:name']}`);
    assert.match(resolved.content, /InputMethodService/);
    assert.match(resolved.content, /override\s+fun\s+onCreateInputView/);
  });

  test('[F13][T1] IME Kotlin implementation supports commitContent GIF insertion & graceful fallback', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const imeSvc = parsed.services.find((s) => s.actions.includes('android.view.InputMethod'));
    assert.ok(imeSvc, 'Expected IME service');
    const resolved = resolveAndroidClassFile(imeSvc.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved IME Kotlin class');
    assert.match(resolved.content, /InputConnectionCompat\.commitContent|commitContent/);
    assert.match(resolved.content, /image\/gif/);
    assert.match(resolved.content, /commitText/);
  });

  test('[F13][T1] IME layout XML exists in res/layout/ for keyboard/GIF picker UI', () => {
    const layouts = listFilesSafe('android/app/src/main/res/layout', (_f, name) => name.endsWith('.xml'));
    const imeLayouts = layouts.filter((f) => {
      const txt = fs.readFileSync(f, 'utf8');
      return /gif|keyboard|ime/i.test(path.basename(f)) || /gif|keyboard/i.test(txt);
    });
    assert.ok(imeLayouts.length >= 1, 'Expected at least one IME/GIF keyboard layout XML in res/layout/');
  });

  test('[F13][T1] FileProvider and file_paths.xml support sharing cached/extracted GIF URIs', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fp = parsed.providers.find((p) => /FileProvider/.test(p.attrs['android:name'] || ''));
    assert.ok(fp, 'Expected FileProvider in AndroidManifest.xml');
    const pathsXml = requireFile('android/app/src/main/res/xml/file_paths.xml');
    assert.match(pathsXml, /<cache-path|<files-path/);
  });

  // =========================================================================
  // F14: Couple Keyboard Room DB & Offline GIFs (6 tests)
  // =========================================================================
  test('[F14][T1] android/app/build.gradle declares Room runtime, ktx, compiler (ksp/kapt), and room-testing', () => {
    const appGradle = requireFile('android/app/build.gradle');
    assert.match(appGradle, /androidx\.room:room-runtime/);
    assert.match(appGradle, /androidx\.room:room-ktx/);
    assert.match(appGradle, /(?:ksp|kapt)\s+['"]androidx\.room:room-compiler/);
    assert.match(appGradle, /androidx\.room:room-testing/);
  });

  test('[F14][T1] android/app/src/main/assets/gifs/ exists and bundles at least 4 .gif files', () => {
    const gifs = listFilesSafe('android/app/src/main/assets/gifs', (_f, name) => name.toLowerCase().endsWith('.gif'));
    assert.ok(gifs.length >= 4, `Expected >= 4 bundled offline GIFs in assets/gifs/, found ${gifs.length}`);
  });

  test('[F14][T1] Every bundled file in assets/gifs/ is a valid binary GIF87a/GIF89a > 100 bytes', () => {
    const gifs = listFilesSafe('android/app/src/main/assets/gifs', (_f, name) => name.toLowerCase().endsWith('.gif'));
    assert.ok(gifs.length >= 4, 'Expected >= 4 .gif files to validate');
    for (const gifPath of gifs) {
      const buf = readBufferSafe(gifPath);
      assert.ok(isValidGifBuffer(buf), `Invalid or stub GIF binary: ${path.relative(ONLYUS_ROOT, gifPath)}`);
    }
  });

  test('[F14][T1] Kotlin Room @Entity, @Dao, and @Database classes exist for Couple Keyboard GIFs', () => {
    const entityFiles = findFilesContaining('android/app/src/main', /@Entity/, /\.kt$/);
    const daoFiles = findFilesContaining('android/app/src/main', /@Dao/, /\.kt$/);
    const dbFiles = findFilesContaining('android/app/src/main', /@Database/, /\.kt$/);
    assert.ok(entityFiles.length >= 1, 'Expected Room @Entity Kotlin class');
    assert.ok(daoFiles.length >= 1, 'Expected Room @Dao Kotlin interface/class');
    assert.ok(dbFiles.length >= 1, 'Expected Room @Database Kotlin class');
  });

  test('[F14][T1] Kotlin GIF catalog/seed asset paths resolve 1-to-1 to files in assets/gifs/', () => {
    const ktFiles = findFilesContaining('android/app/src/main', /gifs\/[A-Za-z0-9_.-]+\.gif/, /\.kt$/);
    assert.ok(ktFiles.length >= 1, 'Expected Kotlin code referencing gifs/*.gif asset paths');
    const referenced = new Set();
    for (const { content } of ktFiles) {
      for (const m of content.matchAll(/gifs\/([A-Za-z0-9_.-]+\.gif)/g)) {
        referenced.add(m[1]);
      }
    }
    assert.ok(referenced.size >= 4, `Expected >= 4 distinct GIF asset references, got ${referenced.size}`);
    for (const fileName of referenced) {
      const fullPath = path.join(ANDROID_APP_ROOT, 'src', 'main', 'assets', 'gifs', fileName);
      assert.ok(fs.existsSync(fullPath), `Dangling GIF asset reference in Kotlin: gifs/${fileName}`);
    }
  });

  test('[F14][T1] Android unit tests exist in android/app/src/test/ covering Room/GIF/IME/FCM', () => {
    const unitTests = listFilesSafe('android/app/src/test', (_f, name) => /\.(kt|java)$/.test(name) && !name.startsWith('Example'));
    assert.ok(unitTests.length >= 1, 'Expected real Kotlin/Java unit tests in android/app/src/test/');
    const combined = unitTests.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(combined, /@Test/);
  });

  // =========================================================================
  // F15: Android Home Screen Widgets (6 tests)
  // =========================================================================
  test('[F15][T1] AndroidManifest.xml registers an AppWidgetProvider <receiver> with APPWIDGET_UPDATE', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected <receiver> with APPWIDGET_UPDATE action in AndroidManifest.xml');
    const meta = widgetReceiver.metaData.find((m) => m['android:name'] === 'android.appwidget.provider');
    assert.ok(meta && meta['android:resource'], 'Expected <meta-data android:name="android.appwidget.provider" .../>');
  });

  test('[F15][T1] Widget @xml provider metadata declares <appwidget-provider> with valid dimensions & initialLayout', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const meta = widgetReceiver.metaData.find((m) => m['android:name'] === 'android.appwidget.provider');
    const xmlRes = resolveXmlResource(meta?.['android:resource']);
    assert.ok(xmlRes, `Missing widget XML ${meta?.['android:resource']}`);
    assert.match(xmlRes.content, /<appwidget-provider\b/);
    assert.match(xmlRes.content, /android:initialLayout=["']@layout\/[A-Za-z0-9_]+["']/);
  });

  test('[F15][T1] Widget @layout uses only RemoteViews-compatible AppWidget tags', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const meta = widgetReceiver.metaData.find((m) => m['android:name'] === 'android.appwidget.provider');
    const xmlRes = resolveXmlResource(meta?.['android:resource']);
    assert.ok(xmlRes, 'Expected widget XML');
    const layoutMatch = xmlRes.content.match(/android:initialLayout=["'](@layout\/[A-Za-z0-9_]+)["']/);
    assert.ok(layoutMatch, 'Expected android:initialLayout="@layout/..."');
    const layoutRes = resolveXmlResource(layoutMatch[1]);
    assert.ok(layoutRes, `Missing widget layout ${layoutMatch[1]}`);
    const check = validateRemoteViewsLayout(layoutRes.content);
    assert.ok(
      check.ok,
      `Invalid RemoteViews tags: forbidden=[${check.forbiddenTags.join(',')}], unknown=[${check.unknownTags.join(',')}]`
    );
  });

  test('[F15][T1] Kotlin AppWidgetProvider reads CapacitorStorage key onlyus_widget_state', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const resolved = resolveAndroidClassFile(widgetReceiver.attrs['android:name']);
    assert.ok(resolved, `Could not resolve Kotlin widget class ${widgetReceiver.attrs['android:name']}`);
    assert.match(resolved.content, /AppWidgetProvider/);
    assert.match(resolved.content, /CapacitorStorage/);
    assert.match(resolved.content, /onlyus_widget_state/);
  });

  test('[F15][T1] src/services/widgetBridge.ts writes onlyus_widget_state via @capacitor/preferences', () => {
    const bridge = requireFile('src/services/widgetBridge.ts');
    assert.match(bridge, /@capacitor\/preferences/);
    assert.match(bridge, /onlyus_widget_state/);
    for (const field of ['daysTogether', 'partnerName', 'myName', 'partnerMood', 'lastMissingYouAt', 'nextCountdownTitle', 'updatedAt']) {
      assert.match(bridge, new RegExp(`\\b${field}\\b`), `widgetBridge must include ${field}`);
    }
  });

  test('[F15][T1] Widget RemoteViews IDs referenced in Kotlin match layout @+id definitions', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const resolved = resolveAndroidClassFile(widgetReceiver.attrs['android:name']);
    const meta = widgetReceiver.metaData.find((m) => m['android:name'] === 'android.appwidget.provider');
    const xmlRes = resolveXmlResource(meta?.['android:resource']);
    const layoutMatch = xmlRes?.content.match(/android:initialLayout=["'](@layout\/[A-Za-z0-9_]+)["']/);
    const layoutRes = resolveXmlResource(layoutMatch?.[1]);
    assert.ok(resolved && layoutRes, 'Expected both widget Kotlin class and layout XML');
    const check = validateRemoteViewsLayout(layoutRes.content);
    const strippedKotlin = resolved.content
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    const rIdMatches = [...strippedKotlin.matchAll(/(?<!android\.)\bR\.id\.([A-Za-z0-9_]+)/g)].map((m) => m[1]);
    assert.ok(rIdMatches.length >= 1, 'Widget Kotlin should update at least one R.id.* view');
    for (const viewId of rIdMatches) {
      assert.ok(check.ids.includes(viewId), `Widget Kotlin references R.id.${viewId} not found in ${layoutMatch[1]}`);
    }
  });

  // =========================================================================
  // F16: Shared Date Planner / Calendar (5 tests)
  // =========================================================================
  test('[F16][T1] Date Planner page/component exists in src/features/ and uses @/design-system', () => {
    const matches = findFilesContaining('src/features', /DatePlanner|date_plans|datePlanner|Date Plan/i, /\.tsx$/);
    assert.ok(matches.length >= 1, 'Expected Date Planner TSX feature implementation');
    assert.ok(matches.some((m) => /@\/design-system/.test(m.content)), 'Date Planner must use @/design-system');
  });

  test('[F16][T1] App.tsx wires a dedicated Date Planner / Calendar route', () => {
    const app = requireFile('src/app/App.tsx');
    assert.match(app, /\/dates|\/date-planner|\/calendar/);
    assert.match(app, /DatePlanner/);
  });

  test('[F16][T1] Date Planner is reachable from UsHubPage or MorePage navigation', () => {
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    const more = requireFile('src/features/settings/MorePage.tsx');
    assert.match(`${hub}\n${more}`, /\/dates|\/date-planner|\/calendar/);
  });

  test('[F16][T1] Date Planner supports local persistence and/or Supabase schema persistence', () => {
    const matches = findFilesContaining('src', /date_plans|onlyus\.dates|onlyus\.date_planner/i, /\.(ts|tsx)$/);
    assert.ok(matches.length >= 1, 'Expected persistence key/table for Date Planner');
  });

  test('[F16][T1] Additive 0007_*.sql migration supports Date Planner table or expanded schema with RLS', () => {
    const files = getMigration0007Files();
    assert.ok(files.length >= 1, 'Expected 0007_*.sql');
    const combined = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(combined, /date_plans|important_dates/i);
  });

  // =========================================================================
  // F17: Missing You Button (5 tests)
  // =========================================================================
  test('[F17][T1] Dedicated Missing You UI component or action exists using miss_you ping kind', () => {
    const matches = findFilesContaining('src', /miss_you/, /\.(ts|tsx)$/);
    assert.ok(matches.length >= 1, 'Expected miss_you action in src/');
    const uiMatches = findFilesContaining('src/features', /Missing You|miss_you/i, /\.tsx$/);
    assert.ok(uiMatches.length >= 1, 'Expected Missing You UI in src/features/');
  });

  test('[F17][T1] HomePage.tsx or UsHubPage.tsx exposes the Missing You button', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    assert.match(`${home}\n${hub}`, /MissingYou|miss_you|Missing You/i);
  });

  test('[F17][T1] Missing You dispatches push notification (send-push) and/or realtime ping', () => {
    const matches = findFilesContaining('src', /miss_you/, /\.(ts|tsx)$/);
    const combined = matches.map((m) => m.content).join('\n');
    assert.match(combined, /send-push|pings|pushNotification|triggerHeartbeat/i);
  });

  test('[F17][T1] Missing You updates widgetBridge state (lastMissingYouAt)', () => {
    const matches = findFilesContaining('src', /lastMissingYouAt|syncWidgetState|updateWidget/i, /\.(ts|tsx)$/);
    assert.ok(matches.length >= 1, 'Expected Missing You / widgetBridge integration');
  });

  test('[F17][T1] 0007_*.sql or 0006 allows miss_you notifications/pings safely', () => {
    const m0006 = requireFile('supabase/migrations/0006_master_hardening_and_couple.sql');
    const m0007 = getMigration0007Files().map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(m0006, /'miss_you'/);
    assert.match(m0007, /miss_you|notifications_kind_check/i);
  });

  // =========================================================================
  // F18: Shared Notes / Lists (5 tests)
  // =========================================================================
  test('[F18][T1] Shared Notes / Lists page exists and uses @/design-system', () => {
    const matches = findFilesContaining('src/features', /SharedNotes|shared_notes|Shared Notes/i, /\.tsx$/);
    assert.ok(matches.length >= 1, 'Expected Shared Notes TSX page');
    assert.ok(matches.some((m) => /@\/design-system/.test(m.content)), 'Shared Notes must use @/design-system');
  });

  test('[F18][T1] App.tsx wires Shared Notes route (/notes or /shared-notes)', () => {
    const app = requireFile('src/app/App.tsx');
    assert.match(app, /\/notes|\/shared-notes/);
    assert.match(app, /SharedNotes/);
  });

  test('[F18][T1] Shared Notes is linked from UsHubPage or MorePage', () => {
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    const more = requireFile('src/features/settings/MorePage.tsx');
    assert.match(`${hub}\n${more}`, /\/notes|\/shared-notes/);
  });

  test('[F18][T1] Shared Notes supports checklists/notes persistence (shared_notes + localStorage)', () => {
    const matches = findFilesContaining('src', /shared_notes/, /\.(ts|tsx)$/);
    assert.ok(matches.length >= 1, 'Expected shared_notes integration in src/');
  });

  test('[F18][T1] Shared Notes includes EmptyState when zero notes exist', () => {
    const matches = findFilesContaining('src/features', /SharedNotes|shared_notes/i, /\.tsx$/);
    assert.ok(matches.some((m) => /<EmptyState\b/.test(m.content)), 'Shared Notes should render <EmptyState> when empty');
  });

  // =========================================================================
  // F19: On This Day Memories (5 tests)
  // =========================================================================
  test('[F19][T1] COPY.memories.onThisDay is defined in src/copy.ts', () => {
    const copy = requireFile('src/copy.ts');
    assert.match(copy, /onThisDay:\s*['"][^'"]+['"]/);
  });

  test('[F19][T1] GalleryPage.tsx renders On This Day throwback section using COPY.memories.onThisDay', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /COPY\.memories\.onThisDay/);
  });

  test('[F19][T1] GalleryPage.tsx filters memories/letters/messages by matching month & day across past years', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /getMonth|getDate|slice\(5,\s*10\)|onThisDay/i);
  });

  test('[F19][T1] On This Day aggregates memories and/or journal/messages with year comparison', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /onThisDayItems|onThisDay/i);
    assert.match(gallery, /getFullYear|slice\(0,\s*4\)|year/i);
  });

  test('[F19][T1] On This Day cards allow opening media or viewing throwback details', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(
      gallery,
      /(?:onThisDayItems|COPY\.memories\.onThisDay)[\s\S]{0,1200}?(?:onClick|openMediaViewer)/i,
      'On This Day section must wire click or media viewer interaction on throwback cards'
    );
  });

  // =========================================================================
  // F20: Backup & Export to ZIP (5 tests)
  // =========================================================================
  test('[F20][T1] jszip is installed in package.json dependencies', () => {
    const pkg = readJsonSafe('package.json');
    const allDeps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
    assert.ok(allDeps.jszip, 'Expected jszip dependency in package.json');
  });

  test('[F20][T1] src/services/backupExport.ts exists and imports JSZip', () => {
    const svc = requireFile('src/services/backupExport.ts');
    assert.match(svc, /from\s+['"]jszip['"]/);
    assert.match(svc, /export.*function/i);
  });

  test('[F20][T1] backupExport.ts packages JSON data (messages, memories, letters, notes/dates) & media blobs', () => {
    const svc = requireFile('src/services/backupExport.ts');
    assert.match(svc, /messages/);
    assert.match(svc, /memories/);
    assert.match(svc, /generateAsync/);
  });

  test('[F20][T1] MorePage.tsx wires Backup & Export button using COPY.more.backupItem', () => {
    const more = requireFile('src/features/settings/MorePage.tsx');
    assert.match(more, /backupExport|exportCoupleBackup/i);
    assert.match(more, /COPY\.more\.backupItem|Backup & Export/i);
  });

  test('[F20][T1] Unit tests exist for backupExport ZIP generation', () => {
    const hasBackupUnit =
      existsSafe('tests/unit/backupExport.test.ts') ||
      findFilesContaining('tests', /backupExport|JSZip/, /\.test\.(ts|tsx|mjs)$/).length > 0;
    assert.ok(hasBackupUnit, 'Expected backupExport unit test coverage');
  });

  // =========================================================================
  // F21: What's New Sheet & Feature Tour in More (5 tests)
  // =========================================================================
  test('[F21][T1] WhatsNewSheet component exists and uses @/design-system Sheet', () => {
    const files = listFilesSafe('src/features', (_f, name) => /WhatsNew.*\.tsx$/i.test(name));
    assert.ok(files.length >= 1, 'Expected WhatsNewSheet TSX component');
    assert.ok(
      files.some((f) => /<Sheet\b/.test(fs.readFileSync(f, 'utf8'))),
      'WhatsNewSheet must use @/design-system Sheet'
    );
  });

  test('[F21][T1] FeatureTourSheet / FeatureTour component exists with multi-step navigation', () => {
    const files = listFilesSafe('src/features', (_f, name) => /FeatureTour.*\.tsx$/i.test(name));
    assert.ok(files.length >= 1, 'Expected FeatureTour TSX component');
    assert.ok(
      files.some((f) => {
        const content = fs.readFileSync(f, 'utf8');
        return /<Sheet\b/.test(content) && /step|next|prev|done/i.test(content);
      }),
      'FeatureTour must render inside Sheet with multi-step state'
    );
  });

  test('[F21][T1] MorePage.tsx exposes triggers to open What\'s New sheet and Feature Tour', () => {
    const more = requireFile('src/features/settings/MorePage.tsx');
    assert.match(more, /WhatsNew|What's New|whatsNew/i);
    assert.match(more, /FeatureTour|Feature Tour|featureTour/i);
  });

  test('[F21][T1] What\'s New & Feature Tour cover v2 features (Cream theme, Outbox, Keyboard, Planner, Notes, Backup, Widgets)', () => {
    const files = listFilesSafe('src/features', (_f, name) => /(?:WhatsNew|FeatureTour).*\.tsx$/i.test(name));
    assert.ok(files.length >= 2, 'Expected both WhatsNew and FeatureTour TSX files');
    const combined = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    for (const kw of [/cream|theme/i, /outbox|offline/i, /keyboard|gif/i, /widget/i, /backup|zip/i]) {
      assert.match(combined, kw, `v2 Discovery content must cover ${kw}`);
    }
  });

  test('[F21][T1] src/copy.ts includes centralized v2 discovery copy in COPY.more or COPY.whatsNew', () => {
    const copy = requireFile('src/copy.ts');
    assert.match(copy, /whatsNew|featureTour/i);
  });

  // =========================================================================
  // F22: Release Readiness, Version Bump, Keystore, CI & Migration Integrity (6 tests)
  // =========================================================================
  test('[F22][T1] package.json version is bumped to 2.0.0', () => {
    const pkg = readJsonSafe('package.json');
    assert.equal(pkg?.version, '2.0.0');
  });

  test('[F22][T1] android/app/build.gradle sets versionCode 20 and versionName "2.0.0"', () => {
    const appGradle = requireFile('android/app/build.gradle');
    assert.match(appGradle, /versionCode\s+20\b/);
    assert.match(appGradle, /versionName\s+["']2\.0\.0["']/);
  });

  test('[F22][T1] public/version.json sets version "2.0.0", versionCode 20, and bhaskar24barmo-stack/us apkUrl', () => {
    const ver = readJsonSafe('public/version.json');
    assert.equal(ver?.version, '2.0.0');
    assert.equal(ver?.versionCode, 20);
    assert.match(ver?.apkUrl || '', /https:\/\/github\.com\/bhaskar24barmo-stack\/us\//);
  });

  test('[F22][T1] .gitignore preserves !android/app/release.keystore and keystore file exists on disk', () => {
    const gi = requireFile('.gitignore');
    assert.match(gi, /!android\/app\/release\.keystore/);
    assert.ok(existsSafe('android/app/release.keystore'), 'android/app/release.keystore must exist');
  });

  test('[F22][T1] CI workflows exist under .github/workflows/ referencing working-directory: onlyus', () => {
    const workflows = listFilesSafe('.github/workflows', (_f, name) => /\.ya?ml$/.test(name), REPO_ROOT);
    assert.ok(workflows.length >= 1, 'Expected GitHub Actions workflows in .github/workflows/');
    const combined = workflows.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(combined, /working-directory:\s*onlyus/);
  });

  test('[F22][T1] Baseline migrations 0001 through 0006 remain intact and non-empty', () => {
    for (const prefix of ['0001_', '0002_', '0003_', '0004_', '0005_', '0006_']) {
      const found = listFilesSafe('supabase/migrations', (_f, name) => name.startsWith(prefix) && name.endsWith('.sql'));
      assert.equal(found.length, 1, `Expected baseline migration ${prefix}*.sql`);
      assert.ok(fs.statSync(found[0]).size > 500, `Baseline migration ${prefix} unexpectedly small`);
    }
  });
});
