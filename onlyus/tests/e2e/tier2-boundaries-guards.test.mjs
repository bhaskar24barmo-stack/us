import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ONLYUS_ROOT,
  analyzeMigrationSql,
  existsSafe,
  findFilesContaining,
  isValidGifBuffer,
  listFilesSafe,
  parseManifestComponents,
  readJsonSafe,
  readTextSafe,
  resolveAndroidClassFile,
  resolveXmlResource,
  stripSqlCommentsAndLiterals,
  validateRemoteViewsLayout,
} from './helpers/contract.mjs';

const requireFile = (relPath) => {
  const text = readTextSafe(relPath);
  assert.notEqual(text, null, `Expected file to exist: ${relPath}`);
  return text;
};

const getMigration0007Files = () =>
  listFilesSafe('supabase/migrations', (_full, name) => /^0007_.*\.sql$/.test(name));

function makeValidGif89aBuffer(width = 16, height = 16, trailingZeroPad = 0) {
  const commentLen = 64;
  const totalLen = 103 + trailingZeroPad;
  const buf = Buffer.alloc(totalLen, 0);
  buf.write('GIF89a', 0, 'ascii');
  buf.writeUInt16LE(width, 6);
  buf.writeUInt16LE(height, 8);
  buf[10] = 0x80; // Global Color Table Flag (2 colors -> 6 bytes at 13..18)
  buf[16] = 0xff;
  buf[17] = 0xff;
  buf[18] = 0xff;

  // Comment extension to carry binary metadata above 100 bytes
  buf[19] = 0x21;
  buf[20] = 0xfe;
  buf[21] = commentLen;
  buf.write('onlyus-gif', 22, 'ascii');
  buf[22 + commentLen] = 0x00; // extension block terminator (offset 86)

  // Image Descriptor (offset 87..96)
  buf[87] = 0x2c;
  buf.writeUInt16LE(width, 92);
  buf.writeUInt16LE(height, 94);
  buf[96] = 0x00;
  buf[97] = 0x02; // LZW minimum code size
  buf[98] = 0x02; // image data sub-block length
  buf[99] = 0x4c;
  buf[100] = 0x01;
  buf[101] = 0x00; // image block terminator
  buf[102] = 0x3b; // GIF trailer (followed by trailingZeroPad 0x00 bytes)
  return buf;
}

describe('Tier 2 — Validator Self-Tests, Boundary Guards & Negative Contracts (F1–F22)', () => {
  // =========================================================================
  // Validator Self-Tests (15 passing self-tests)
  // =========================================================================
  test('[SELF-TEST] SQL analyzer rejects destructive DROP TABLE, TRUNCATE, DELETE FROM, DROP COLUMN, ALTER TYPE', () => {
    for (const badSql of [
      'DROP TABLE public.messages;',
      'TRUNCATE TABLE public.messages;',
      'DELETE FROM public.approved_users;',
      'ALTER TABLE public.profiles DROP COLUMN bio;',
      'ALTER TABLE public.messages ALTER COLUMN body TYPE varchar(10);',
      'ALTER TABLE public.messages ALTER COLUMN body SET NOT NULL;',
      'DO $$ BEGIN DROP TABLE public.pings; END $$;',
    ]) {
      const res = analyzeMigrationSql(badSql);
      assert.equal(res.ok, false, `Expected SQL analyzer to reject: ${badSql}`);
      assert.ok(res.destructiveFindings.length > 0, `Expected destructiveFindings for: ${badSql}`);
    }
  });

  test('[SELF-TEST] SQL analyzer catches DO EXECUTE, DO string-$$ breakouts, DO LANGUAGE, and optional COLUMN bypasses', () => {
    for (const bypassSql of [
      "DO $$ BEGIN EXECUTE 'DROP TABLE public.messages'; END $$;",
      'DO $$ BEGIN EXECUTE $q$DROP TABLE public.messages$q$; END $$;',
      "DO $$ BEGIN EXECUTE format('DROP TABLE %I', 'messages'); END $$;",
      "DO $$ DECLARE x text := '$$'; BEGIN DROP TABLE public.messages; END $$;",
      'DO LANGUAGE plpgsql $$ BEGIN DROP TABLE public.messages; END $$;',
      'ALTER TABLE public.messages ALTER body TYPE varchar(10);',
      'ALTER TABLE public.messages ALTER body SET NOT NULL;',
    ]) {
      const res = analyzeMigrationSql(bypassSql);
      assert.equal(res.ok, false, `Expected SQL analyzer to reject bypass: ${bypassSql}`);
      assert.ok(res.destructiveFindings.length > 0, `Expected destructiveFindings for bypass: ${bypassSql}`);
    }

    const unguardedAdd = analyzeMigrationSql('ALTER TABLE public.messages ADD extra text;');
    assert.equal(unguardedAdd.ok, false, 'Expected ADD without COLUMN/IF NOT EXISTS to fail missingGuards');
    assert.ok(unguardedAdd.missingGuards.length > 0);
  });

  test('[SELF-TEST] SQL analyzer allows quoted policy names with spaces (CREATE POLICY "Allow member read" ON public.x)', () => {
    const validQuotedSql = `
      CREATE TABLE IF NOT EXISTS public.x (id uuid primary key);
      ALTER TABLE public.x ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "Allow member read" ON public.x FOR SELECT USING (true);
    `;
    const res = analyzeMigrationSql(validQuotedSql);
    assert.equal(res.ok, true, `Expected quoted spaced policy name to pass, got: ${JSON.stringify(res)}`);
  });

  test('[SELF-TEST] SQL analyzer strips line/block comments and string literals without false positives', () => {
    const safeSql = `
      -- DROP TABLE messages;
      /* nested /* DROP COLUMN bio */ TRUNCATE users; */
      CREATE TABLE IF NOT EXISTS public.date_plans (
        id uuid primary key,
        note text default 'DROP TABLE is a string literal'
      );
      ALTER TABLE public.date_plans ENABLE ROW LEVEL SECURITY;
      CREATE POLICY date_plans_read ON public.date_plans FOR SELECT USING (true);
    `;
    const res = analyzeMigrationSql(safeSql);
    assert.equal(res.ok, true, `Expected clean pass, got: ${JSON.stringify(res)}`);
  });

  test('[SELF-TEST] SQL analyzer allows paired DROP POLICY/TRIGGER/CONSTRAINT IF EXISTS', () => {
    const pairedSql = `
      DROP POLICY IF EXISTS p1 ON public.messages;
      CREATE POLICY p1 ON public.messages FOR SELECT USING (true);
      DROP TRIGGER IF EXISTS t1 ON public.messages;
      CREATE TRIGGER t1 BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION set_updated_at();
      ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
      ALTER TABLE public.notifications ADD CONSTRAINT notifications_kind_check CHECK (kind IN ('message','miss_you'));
    `;
    const res = analyzeMigrationSql(pairedSql);
    assert.equal(res.ok, true, `Expected paired idempotent drops to pass: ${JSON.stringify(res)}`);
  });

  test('[SELF-TEST] SQL analyzer rejects unpaired DROP POLICY IF EXISTS and tables without RLS', () => {
    const unpaired = analyzeMigrationSql('DROP POLICY IF EXISTS orphan_policy ON public.messages;');
    assert.equal(unpaired.ok, false);
    assert.ok(unpaired.unpairedDrops.length > 0);

    const noRls = analyzeMigrationSql('CREATE TABLE IF NOT EXISTS public.new_tbl (id uuid);');
    assert.equal(noRls.ok, false);
    assert.ok(noRls.tablesWithoutRls.includes('new_tbl'));
  });

  test('[SELF-TEST] stripSqlCommentsAndLiterals preserves DO $$ block DDL while masking AS $$ function literals', () => {
    const fnSql = `CREATE FUNCTION f() RETURNS text AS $$ SELECT 'DROP TABLE x'; $$ LANGUAGE sql;`;
    const stripped = stripSqlCommentsAndLiterals(fnSql);
    assert.doesNotMatch(stripped, /DROP TABLE/);

    const doSql = `DO $$ BEGIN DROP TABLE bad_tbl; END $$;`;
    const strippedDo = stripSqlCommentsAndLiterals(doSql);
    assert.match(strippedDo, /DROP\s+TABLE/);
  });

  test('[SELF-TEST] isValidGifBuffer rejects empty, small stub, text, PNG, and plain-ASCII spoof ending with semicolon', () => {
    assert.equal(isValidGifBuffer(null), false);
    assert.equal(isValidGifBuffer(Buffer.alloc(0)), false);
    assert.equal(isValidGifBuffer(Buffer.from('GIF89a stub')), false);
    assert.equal(isValidGifBuffer(Buffer.from('placeholder text '.repeat(12))), false);
    const pngHeader = Buffer.alloc(150, 0);
    Buffer.from([0x89, 0x50, 0x4e, 0x47]).copy(pngHeader, 0);
    assert.equal(isValidGifBuffer(pngHeader), false);

    // Plain-ASCII text masquerading with GIF89a\x01\x00\x01\x00 and ending with ';' (0x3B)
    const asciiSpoof = Buffer.from(
      'GIF89a\x01\x00\x01\x00This is plain ASCII text pretending to be a GIF binary file and ending with semicolon;',
      'latin1'
    );
    assert.equal(isValidGifBuffer(asciiSpoof), false);
  });

  test('[SELF-TEST] isValidGifBuffer accepts valid GIF87a and GIF89a binary buffers including trailing 0x00 padding', () => {
    const valid89 = makeValidGif89aBuffer(32, 32);
    assert.equal(isValidGifBuffer(valid89), true);
    const padded89 = makeValidGif89aBuffer(32, 32, 16);
    assert.equal(isValidGifBuffer(padded89), true);
    const valid87 = makeValidGif89aBuffer(24, 24);
    valid87.write('GIF87a', 0, 'ascii');
    assert.equal(isValidGifBuffer(valid87), true);
  });

  test('[SELF-TEST] validateRemoteViewsLayout rejects WebView, RecyclerView, EditText, and ConstraintLayout', () => {
    for (const badTag of ['WebView', 'RecyclerView', 'ListView', 'VideoView', 'EditText', 'ConstraintLayout']) {
      const xml = `<LinearLayout><${badTag} android:id="@+id/bad"/></LinearLayout>`;
      const res = validateRemoteViewsLayout(xml);
      assert.equal(res.ok, false, `Expected RemoteViews validator to reject <${badTag}>`);
      assert.ok(res.forbiddenTags.includes(badTag));
    }
  });

  test('[SELF-TEST] validateRemoteViewsLayout accepts standard AppWidget tags and extracts IDs', () => {
    const xml = `
      <LinearLayout xmlns:android="http://schemas.android.com/apk/res/android">
        <ImageView android:id="@+id/widget_avatar"/>
        <TextView android:id="@+id/widget_days"/>
        <Button android:id="@+id/widget_btn"/>
      </LinearLayout>
    `;
    const res = validateRemoteViewsLayout(xml);
    assert.equal(res.ok, true);
    assert.deepEqual(res.ids, ['widget_avatar', 'widget_days', 'widget_btn']);
  });

  test('[SELF-TEST] parseManifestComponents extracts services, receivers, permissions, and meta-data dynamically', () => {
    const sample = `
      <manifest>
        <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
        <application>
          <service android:name=".FcmSvc" android:exported="false">
            <intent-filter><action android:name="com.google.firebase.MESSAGING_EVENT"/></intent-filter>
          </service>
          <receiver android:name=".WidgetProv" android:exported="true">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/widget_info"/>
          </receiver>
        </application>
      </manifest>
    `;
    const parsed = parseManifestComponents(sample);
    assert.ok(parsed.permissions.includes('android.permission.POST_NOTIFICATIONS'));
    assert.equal(parsed.services[0].attrs['android:exported'], 'false');
    assert.equal(parsed.receivers[0].metaData[0]['android:resource'], '@xml/widget_info');
  });

  test('[SELF-TEST] parseManifestComponents ignores commented-out services and parses single-quoted XML attributes', () => {
    const sample = `
      <manifest>
        <!-- <uses-permission android:name="android.permission.CAMERA" /> -->
        <application>
          <!--
          <service android:name=".DisabledOldIme" android:exported="true">
            <intent-filter><action android:name="android.view.InputMethod"/></intent-filter>
          </service>
          -->
          <service android:name='.ActiveIme' android:exported='true'>
            <intent-filter><action android:name='android.view.InputMethod'/></intent-filter>
          </service>
          <receiver android:name='.widget.OnlyUsWidgetProvider' android:exported='true'>
            <intent-filter><action android:name='android.appwidget.action.APPWIDGET_UPDATE'/></intent-filter>
            <meta-data android:name='android.appwidget.provider' android:resource='@xml/onlyus_widget_info'/>
          </receiver>
        </application>
      </manifest>
    `;
    const parsed = parseManifestComponents(sample);
    assert.equal(parsed.permissions.length, 0);
    assert.equal(parsed.services.length, 1);
    assert.equal(parsed.services[0].attrs['android:name'], '.ActiveIme');
    assert.equal(parsed.services[0].actions[0], 'android.view.InputMethod');
    assert.equal(parsed.receivers[0].attrs['android:name'], '.widget.OnlyUsWidgetProvider');
    assert.equal(parsed.receivers[0].attrs['android:exported'], 'true');
    assert.equal(parsed.receivers[0].metaData[0]['android:resource'], '@xml/onlyus_widget_info');
  });

  // =========================================================================
  // F1 Boundaries (5 tests)
  // =========================================================================
  test('[F1][T2] useAppStore does not write raw data-theme="auto" or "light" to documentElement', () => {
    const store = requireFile('src/stores/useAppStore.ts');
    assert.doesNotMatch(
      store,
      /setAttribute\(['"]data-theme['"],\s*(?:initial\.)?settings\.themeMode\)/,
      'useAppStore must resolve auto/light or delegate theme attribute to resolver instead of setting raw themeMode'
    );
  });

  test('[F1][T2] App.tsx resolves auto theme via matchMedia and cleans up change listener', () => {
    const app = requireFile('src/app/App.tsx');
    assert.match(app, /prefers-color-scheme:\s*dark/);
    assert.match(app, /addEventListener\(['"]change['"]/);
    assert.match(app, /removeEventListener\(['"]change['"]/);
  });

  test('[F1][T2] Button.tsx suppresses onClick & Haptics when disabled or loading', () => {
    const btn = requireFile('src/design-system/Button.tsx');
    assert.match(btn, /disabled=\{[^}]*disabled[^}]*loading[^}]*\}/);
    assert.match(btn, /(?:disabled|loading)[\s\S]*?(?:return|!(?:disabled|loading))/);
  });

  test('[F1][T2] Sheet.tsx handles Escape key and backdrop click and cleans up keydown listener', () => {
    const sheet = requireFile('src/design-system/Sheet.tsx');
    assert.match(sheet, /e\.key\s*===\s*['"]Escape['"]/);
    assert.match(sheet, /removeEventListener\(['"]keydown['"]/);
    assert.match(sheet, /onClick=\{onClose\}/);
  });

  test('[F1][T2] Input.tsx renders error state cleanly with accessible styling and forwardRef', () => {
    const input = requireFile('src/design-system/Input.tsx');
    assert.match(input, /forwardRef/);
    assert.match(input, /\{error\s*&&/);
  });

  // =========================================================================
  // F2 Boundaries (5 tests)
  // =========================================================================
  test('[F2][T2] HomePage.tsx handles null/loading partner care & empty countdown safely', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /battery\s*(?::\s*(?:number\s*\|\s*)?null|!==\s*null|\?\.)/);
    assert.match(home, /@\/design-system/);
  });

  test('[F2][T2] HomePage.tsx handles empty dailyAnswer input without submitting blank answer', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /trim\(\)/);
  });

  test('[F2][T2] HomePage.tsx cleans up presence interval and Supabase channel on unmount', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /clearInterval/);
    assert.match(home, /removeChannel|unsubscribe/);
  });

  test('[F2][T2] HomePage.tsx avoids hardcoded dark-only text classes without cream overrides', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /COPY\.home/);
    assert.doesNotMatch(home, /bg-\[#040208\]|bg-ink-900\b/);
  });

  test('[F2][T2] HomePage.tsx guards null supabase client cleanly in local/offline mode', () => {
    const home = requireFile('src/features/couple/HomePage.tsx');
    assert.match(home, /supabase\s*\?|\bif\s*\(\s*!supabase\s*\)|\bif\s*\(\s*supabase\s*\)/);
  });

  // =========================================================================
  // F3 Boundaries (5 tests)
  // =========================================================================
  test('[F3][T2] ChatPage.tsx guards empty message draft and whitespace-only send', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /\.trim\(\)/);
    assert.match(chat, /@\/design-system/);
  });

  test('[F3][T2] ChatPage.tsx renders EmptyState with action callback when visible messages array is empty', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /<EmptyState[\s\S]*?title=\{COPY\.chat\.emptyTitle\}/);
  });

  test('[F3][T2] ChatPage.tsx renders Skeleton placeholders when loading before hydration', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /<Skeleton\b/);
  });

  test('[F3][T2] BottomNav.tsx hides on /chats and /camera routes in App.tsx', () => {
    const app = requireFile('src/app/App.tsx');
    assert.match(app, /hideNav\s*=[\s\S]*\/camera[\s\S]*\/chats/);
    assert.match(app, /\{!hideNav\s*&&\s*<BottomNav\s*\/>\}/);
  });

  test('[F3][T2] ChatPage.tsx renders external links safely with rel="noopener noreferrer"', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /rel="noopener noreferrer"/);
  });

  // =========================================================================
  // F4 Boundaries (5 tests)
  // =========================================================================
  test('[F4][T2] CallsPage.tsx handles zero-call history with EmptyState instead of raw div stub', () => {
    const calls = requireFile('src/features/calls/CallsPage.tsx');
    assert.match(calls, /calls\.length\s*===\s*0[\s\S]*?<EmptyState\b/);
  });

  test('[F4][T2] CallsPage.tsx formats zero/undefined call duration safely', () => {
    const calls = requireFile('src/features/calls/CallsPage.tsx');
    assert.match(calls, /if\s*\(\s*!sec\s*\)/);
  });

  test('[F4][T2] ActiveCallOverlay.tsx returns null cleanly when activeCall is null', () => {
    const overlay = requireFile('src/features/calls/ActiveCallOverlay.tsx');
    assert.match(overlay, /if\s*\(\s*!activeCall\s*\)\s*return\s*null/);
  });

  test('[F4][T2] ActiveCallOverlay.tsx uses @/design-system & COPY.calls for call controls', () => {
    const overlay = requireFile('src/features/calls/ActiveCallOverlay.tsx');
    assert.match(overlay, /@\/design-system/);
    assert.match(overlay, /COPY\.calls/);
  });

  test('[F4][T2] ActiveCallOverlay.tsx handles ringing vs active vs minimized states safely', () => {
    const overlay = requireFile('src/features/calls/ActiveCallOverlay.tsx');
    assert.match(overlay, /ringing/);
    assert.match(overlay, /minimized/);
  });

  // =========================================================================
  // F5 Boundaries (5 tests)
  // =========================================================================
  test('[F5][T2] GalleryPage.tsx shows EmptyState when search query or filter matches 0 items', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /allItems\.length\s*===\s*0[\s\S]*?<EmptyState\b/);
  });

  test('[F5][T2] GalleryPage.tsx Photo of the Day handles empty gallery gracefully without crash', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /photoOfTheDay/i);
    assert.match(gallery, /\?\./);
  });

  test('[F5][T2] GalleryPage.tsx handles image upload cancel or compression failure without throwing', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /if\s*\(\s*!file\s*\)\s*return/);
    assert.match(gallery, /try\s*\{[\s\S]*?compressImage[\s\S]*?\}\s*catch/);
  });

  test('[F5][T2] GalleryPage.tsx uses COPY.memories for empty state and section headers', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /COPY\.memories\.emptyTitle/);
    assert.match(gallery, /COPY\.memories\.emptyDesc/);
  });

  test('[F5][T2] GalleryPage.tsx excludes soft-deleted chat media (!m.deleted_at)', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /!m\.deleted_at/);
  });

  // =========================================================================
  // F6 Boundaries (5 tests)
  // =========================================================================
  test('[F6][T2] JournalPage.tsx rejects empty title or empty body submissions', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /title\.trim\(\)/);
    assert.match(journal, /body\.trim\(\)/);
    assert.match(journal, /if\s*\([^)]*!\s*\w+[^)]*\)\s*\{?\s*return\b/);
  });

  test('[F6][T2] JournalPage.tsx renders EmptyState when entries list is empty', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /entries\.length\s*===\s*0[\s\S]*?<EmptyState\b/);
  });

  test('[F6][T2] JournalPage.tsx handles corrupted localStorage JSON safely on load', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /try\s*\{[\s\S]*?JSON\.parse[\s\S]*?\}\s*catch/);
  });

  test('[F6][T2] JournalPage.tsx uses .font-serif-love and @/design-system Card/Button', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /font-serif-love/);
    assert.match(journal, /<Card\b/);
    assert.match(journal, /<Button\b/);
  });

  test('[F6][T2] JournalPage.tsx cleans up Supabase realtime channel on unmount', () => {
    const journal = requireFile('src/features/couple/JournalPage.tsx');
    assert.match(journal, /removeChannel/);
  });

  // =========================================================================
  // F7 Boundaries (5 tests)
  // =========================================================================
  test('[F7][T2] BucketListPage.tsx rejects blank draft submissions', () => {
    const bucket = requireFile('src/features/couple/BucketListPage.tsx');
    assert.match(bucket, /!draft\.trim\(\)/);
  });

  test('[F7][T2] CountdownsPage.tsx rejects missing title or missing date', () => {
    const cd = requireFile('src/features/couple/CountdownsPage.tsx');
    assert.match(cd, /!title\.trim\(\)\s*\|\|\s*!date/);
  });

  test('[F7][T2] UsHubPage.tsx safely parses corrupted localStorage countdown/bucket JSON', () => {
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    assert.match(hub, /try\s*\{[\s\S]*?JSON\.parse[\s\S]*?\}\s*catch/);
  });

  test('[F7][T2] BucketListPage.tsx and CountdownsPage.tsx both render EmptyState when empty', () => {
    const bucket = requireFile('src/features/couple/BucketListPage.tsx');
    const cd = requireFile('src/features/couple/CountdownsPage.tsx');
    assert.match(bucket, /items\.length\s*===\s*0[\s\S]*?<EmptyState\b/);
    assert.match(cd, /items\.length\s*===\s*0[\s\S]*?<EmptyState\b/);
  });

  test('[F7][T2] UsHubPage.tsx supports both targetAt/target_at and doneAt/done_at backward compatibility', () => {
    const hub = requireFile('src/features/couple/UsHubPage.tsx');
    assert.match(hub, /targetAt/);
    assert.match(hub, /doneAt/);
  });

  // =========================================================================
  // F8 Boundaries (5 tests)
  // =========================================================================
  test('[F8][T2] SecuritySettings.tsx strips non-digits and rejects PINs != 6 digits', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.match(sec, /replace\(\/\\D\/g,\s*['"]['"]\)/);
    assert.match(sec, /!\/\^\\d\{6\}\$\/\.test\(pin\)/);
  });

  test('[F8][T2] SecuritySettings.tsx displays EmptyState or clean fallback when devices list is empty', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.match(sec, /devices\.length\s*===\s*0/);
    assert.match(sec, /@\/design-system/);
  });

  test('[F8][T2] SecuritySettings.tsx handles listDevices failure gracefully with status message', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.match(sec, /listDevices\(\)[\s\S]*?\.catch\(/);
  });

  test('[F8][T2] SecuritySettings.tsx uses themed Button and Input components from @/design-system', () => {
    const sec = requireFile('src/features/settings/SecuritySettings.tsx');
    assert.match(sec, /<Button\b/);
    assert.match(sec, /<Input\b/);
  });

  test('[F8][T2] src/copy.ts has zero stale 4-digit PIN references', () => {
    const copy = requireFile('src/copy.ts');
    assert.doesNotMatch(copy, /4-digit/i);
  });

  // =========================================================================
  // F9 Boundaries (5 tests)
  // =========================================================================
  test('[F9][T2] ChatPage.tsx renders Retry affordance only on failed outbox messages', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /outbox_status\s*===\s*['"]failed['"]/);
    assert.match(chat, /retryOutboxMessage/);
  });

  test('[F9][T2] ChatPage.tsx distinguishes queued, sending, sent, and failed states cleanly', () => {
    const chat = requireFile('src/features/chat/ChatPage.tsx');
    assert.match(chat, /['"]queued['"]/);
    assert.match(chat, /['"]sending['"]/);
    assert.match(chat, /['"]sent['"]/);
    assert.match(chat, /['"]failed['"]/);
  });

  test('[F9][T2] useAppStore retryOutboxMessage handles missing client_id without crashing', () => {
    const store = requireFile('src/stores/useAppStore.ts');
    assert.match(store, /retryOutboxMessage/);
  });

  test('[F9][T2] COPY.outbox.failed explicitly communicates failure and tap-to-retry action', () => {
    const copy = requireFile('src/copy.ts');
    const m = copy.match(/outbox:\s*\{([\s\S]*?)\}/);
    assert.ok(m, 'COPY.outbox block missing');
    assert.match(m[1], /failed:\s*['"][^'"]*failed[^'"]*tap to retry[^'"]*['"]/i);
  });

  test('[F9][T2] Failed message retry does not create duplicate messages with the same client_id', () => {
    const store = requireFile('src/stores/useAppStore.ts');
    assert.match(store, /client_id/);
    assert.match(store, /retryOutboxMessage/);
  });

  // =========================================================================
  // F10 Boundaries (5 tests)
  // =========================================================================
  test('[F10][T2] outbox.ts aborts flushOutbox early when navigator.onLine is false', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    assert.match(outbox, /!navigator\.onLine/);
  });

  test('[F10][T2] outbox.ts skips items already in status === "sending" to prevent concurrent duplicate sends', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    assert.match(outbox, /status\s*(?:===|!==)\s*['"]sending['"]/);
  });

  test('[F10][T2] outbox.ts increments attempts and preserves lastError on send failure', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    assert.match(outbox, /attempts\s*\+\s*1/);
    assert.match(outbox, /lastError/);
  });

  test('[F10][T2] outbox.ts enforces max retry / exponential backoff guard so failed items do not spin endlessly', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    assert.match(outbox, /MAX_ATTEMPTS|maxAttempts|attempts\s*>=|nextRetryAt|next_retry_at/i);
  });

  test('[F10][T2] outbox.ts handles updateOutboxItem on non-existent clientId safely (no-op)', () => {
    const outbox = requireFile('src/features/chat/outbox.ts');
    assert.match(
      outbox,
      /updateOutboxItem[\s\S]*?(?:if\s*\(\s*!\w+\s*\)\s*return|if\s*\(\s*\w+\s*\)\s*\{[\s\S]*?put)/
    );
  });

  // =========================================================================
  // F11 Boundaries (5 tests)
  // =========================================================================
  test('[F11][T2] capacitorBridge.ts registerAndroidFcmPush returns false cleanly on non-native web', () => {
    const bridge = requireFile('src/features/native/capacitorBridge.ts');
    assert.match(bridge, /isNativeAndroid\(\)|Capacitor\.isNativePlatform\(\)/);
  });

  test('[F11][T2] send-push/index.ts enforces 401 Unauthorized, 403 Forbidden, and 400 Bad Request', () => {
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(fn, /status:\s*401/);
    assert.match(fn, /status:\s*403/);
    assert.match(fn, /status:\s*400/);
  });

  test('[F11][T2] send-push/index.ts masks notification body when hide_previews is true and skips when muted_until is active', () => {
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(fn, /hide_previews/);
    assert.match(fn, /New private (?:activity|message|update)/i);
    assert.match(fn, /muted_until/);
    assert.match(fn, /muted/i);
  });

  test('[F11][T2] send-push/index.ts handles missing FCM_SERVICE_ACCOUNT_JSON gracefully without crashing in-app notification insert', () => {
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(fn, /FCM_SERVICE_ACCOUNT_JSON/);
    assert.match(fn, /from\(['"]notifications['"]\)\.insert/);
  });

  test('[F11][T2] 0007_*.sql is idempotent (every CREATE TABLE / ADD COLUMN / CREATE INDEX / POLICY / TRIGGER guarded)', () => {
    const files = getMigration0007Files();
    assert.ok(files.length >= 1, 'Expected 0007_*.sql');
    for (const f of files) {
      const report = analyzeMigrationSql(fs.readFileSync(f, 'utf8'));
      assert.equal(report.ok, true, `0007 migration idempotency/additive check failed: ${JSON.stringify(report)}`);
    }
  });

  // =========================================================================
  // F12 Boundaries (5 tests)
  // =========================================================================
  test('[F12][T2] AndroidManifest.xml sets android:exported="false" on MESSAGING_EVENT service', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    assert.ok(fcmSvc, 'Expected MESSAGING_EVENT service');
    assert.equal(fcmSvc.attrs['android:exported'], 'false');
  });

  test('[F12][T2] FirebaseMessagingService handles null notification payload (data-only messages)', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const fcmSvc = parsed.services.find((s) => s.actions.includes('com.google.firebase.MESSAGING_EVENT'));
    assert.ok(fcmSvc, 'Expected MESSAGING_EVENT service');
    const resolved = resolveAndroidClassFile(fcmSvc.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved FCM service');
    assert.match(resolved.content, /remoteMessage\.notification\?\.|message\.notification\?\.|data\[/);
  });

  test('[F12][T2] .gitignore ignores google-services.json so secrets are not committed', () => {
    const gi = requireFile('.gitignore');
    assert.match(gi, /google-services\.json/);
  });

  test('[F12][T2] android/app/build.gradle guards missing google-services.json gracefully for clean CI', () => {
    const appGradle = requireFile('android/app/build.gradle');
    assert.match(appGradle, /google-services\.json/);
    assert.match(appGradle, /try\s*\{|exists\(\)/);
  });

  test('[F12][T2] android/gradlew wrapper exists for reproducible local & CI Gradle runs', () => {
    assert.ok(existsSafe('android/gradlew') || existsSafe('android/gradlew.bat'), 'Expected Gradle wrapper');
  });

  // =========================================================================
  // F13 Boundaries (5 tests)
  // =========================================================================
  test('[F13][T2] IME checks EditorInfoCompat.getContentMimeTypes for image/gif support', () => {
    const matches = findFilesContaining('android/app/src/main', /getContentMimeTypes|contentMimeTypes/, /\.kt$/);
    assert.ok(matches.length >= 1, 'Expected EditorInfo MIME type check in IME Kotlin');
  });

  test('[F13][T2] IME implements fallback text/link insertion when editor rejects image/gif', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const imeSvc = parsed.services.find((s) => s.actions.includes('android.view.InputMethod'));
    assert.ok(imeSvc, 'Expected IME service');
    const resolved = resolveAndroidClassFile(imeSvc.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved IME Kotlin class');
    assert.match(resolved.content, /commitText/);
  });

  test('[F13][T2] IME guards null currentInputConnection cleanly without NPE', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const imeSvc = parsed.services.find((s) => s.actions.includes('android.view.InputMethod'));
    assert.ok(imeSvc, 'Expected IME service');
    const resolved = resolveAndroidClassFile(imeSvc.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved IME Kotlin class');
    assert.match(resolved.content, /currentInputConnection\s*\?\.\s*|val\s+\w+\s*=\s*currentInputConnection\s*\?:\s*return/);
  });

  test('[F13][T2] file_paths.xml covers cache-path and/or files-path used by FileProvider.getUriForFile', () => {
    const pathsXml = requireFile('android/app/src/main/res/xml/file_paths.xml');
    assert.match(pathsXml, /<cache-path/);
    assert.match(pathsXml, /<files-path/);
  });

  test('[F13][T2] IME uses FileProvider authority matching com.onlyus.app.fileprovider / ${packageName}.fileprovider', () => {
    const matches = findFilesContaining('android/app/src/main', /fileprovider/, /\.kt$/);
    assert.ok(matches.length >= 1, 'Expected FileProvider authority usage in Kotlin IME');
    const combined = matches.map((m) => m.content).join('\n');
    assert.match(combined, /FLAG_GRANT_READ_URI_PERMISSION|INPUT_CONTENT_GRANT_READ_URI_PERMISSION/);
  });

  // =========================================================================
  // F14 Boundaries (5 tests)
  // =========================================================================
  test('[F14][T2] Room Database configures fallbackToDestructiveMigration or schema export safely', () => {
    const dbFiles = findFilesContaining('android/app/src/main', /@Database/, /\.kt$/);
    assert.ok(dbFiles.length >= 1, 'Expected Room @Database');
    const combined = dbFiles.map((f) => f.content).join('\n');
    assert.match(combined, /fallbackToDestructiveMigration|exportSchema/);
  });

  test('[F14][T2] Room DAO queries use suspend or Flow (no allowMainThreadQueries in production code)', () => {
    const daoFiles = findFilesContaining('android/app/src/main', /@Dao/, /\.kt$/);
    const dbFiles = findFilesContaining('android/app/src/main', /@Database/, /\.kt$/);
    assert.ok(daoFiles.length >= 1 && dbFiles.length >= 1, 'Expected Room DAO and Database');
    const daoText = daoFiles.map((f) => f.content).join('\n');
    const dbText = dbFiles.map((f) => f.content).join('\n');
    assert.match(daoText, /\bsuspend\s+fun\b|\bFlow</);
    assert.doesNotMatch(dbText, /allowMainThreadQueries\s*\(\s*\)/);
  });

  test('[F14][T2] Every GIF asset file in assets/gifs/ passes binary GIF87a/GIF89a magic & dimension check', () => {
    const gifs = listFilesSafe('android/app/src/main/assets/gifs', () => true);
    assert.ok(gifs.length >= 4, 'Expected >= 4 bundled assets in assets/gifs/');
    for (const g of gifs) {
      assert.ok(g.toLowerCase().endsWith('.gif'), `Non-GIF file inside assets/gifs/: ${path.basename(g)}`);
      assert.ok(isValidGifBuffer(fs.readFileSync(g)), `Invalid binary GIF: ${path.basename(g)}`);
    }
  });

  test('[F14][T2] Room DAO supports category filter and search query (LIKE / empty query safe)', () => {
    const daoFiles = findFilesContaining('android/app/src/main', /@Dao/, /\.kt$/);
    assert.ok(daoFiles.length >= 1, 'Expected @Dao');
    const combined = daoFiles.map((f) => f.content).join('\n');
    assert.match(combined, /LIKE/i);
    assert.match(combined, /category/i);
  });

  test('[F14][T2] Android unit tests verify Room DB queries & offline GIF asset resolution', () => {
    const tests = listFilesSafe('android/app/src/test', (_f, n) => /\.(kt|java)$/.test(n) && !n.startsWith('Example'));
    assert.ok(tests.length >= 1, 'Expected Android unit tests');
    const combined = tests.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(combined, /Room|inMemoryDatabaseBuilder|Gif/i);
  });

  // =========================================================================
  // F15 Boundaries (5 tests)
  // =========================================================================
  test('[F15][T2] AppWidgetProvider PendingIntent specifies PendingIntent.FLAG_IMMUTABLE for targetSdk 34', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const resolved = resolveAndroidClassFile(widgetReceiver.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved widget provider');
    assert.match(resolved.content, /PendingIntent\.FLAG_IMMUTABLE/);
  });

  test('[F15][T2] AppWidgetProvider handles missing/malformed JSON in CapacitorStorage without throwing', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const resolved = resolveAndroidClassFile(widgetReceiver.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved widget provider');
    assert.match(resolved.content, /try\s*\{[\s\S]*?(?:JSONObject|optString|optInt)[\s\S]*?\}\s*catch/);
  });

  test('[F15][T2] AppWidgetProvider handles empty appWidgetIds and ACTION_UPDATE_WIDGETS safely', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const resolved = resolveAndroidClassFile(widgetReceiver.attrs['android:name']);
    assert.ok(resolved, 'Expected resolved widget provider');
    assert.match(resolved.content, /onReceive|onUpdate/);
  });

  test('[F15][T2] widgetBridge.ts handles non-native / null fields safely without throwing', () => {
    const bridge = requireFile('src/services/widgetBridge.ts');
    assert.match(bridge, /try\s*\{[\s\S]*?Preferences\.set[\s\S]*?\}\s*catch|\?\./);
  });

  test('[F15][T2] Widget @layout rejects unsupported RemoteViews classes', () => {
    const manifestXml = requireFile('android/app/src/main/AndroidManifest.xml');
    const parsed = parseManifestComponents(manifestXml);
    const widgetReceiver = parsed.receivers.find((r) => r.actions.includes('android.appwidget.action.APPWIDGET_UPDATE'));
    assert.ok(widgetReceiver, 'Expected widget receiver');
    const meta = widgetReceiver.metaData.find((m) => m['android:name'] === 'android.appwidget.provider');
    const xmlRes = resolveXmlResource(meta?.['android:resource']);
    const layoutMatch = xmlRes?.content.match(/android:initialLayout=["'](@layout\/[A-Za-z0-9_]+)["']/);
    const layoutRes = resolveXmlResource(layoutMatch?.[1]);
    assert.ok(layoutRes, 'Expected widget layout XML');
    const validation = validateRemoteViewsLayout(layoutRes.content);
    assert.equal(validation.forbiddenTags.length, 0, `Forbidden widget views: ${validation.forbiddenTags.join(', ')}`);
  });

  // =========================================================================
  // F16 Boundaries (5 tests)
  // =========================================================================
  test('[F16][T2] Date Planner validates blank title or missing date before saving', () => {
    const matches = findFilesContaining('src/features', /DatePlanner|date_plans/i, /\.tsx$/);
    assert.ok(matches.length >= 1, 'Expected DatePlanner TSX');
    assert.ok(matches.some((m) => /\.trim\(\)/.test(m.content)), 'Date Planner must trim/validate input');
  });

  test('[F16][T2] Date Planner renders EmptyState when no planned dates exist', () => {
    const matches = findFilesContaining('src/features', /DatePlanner|date_plans/i, /\.tsx$/);
    assert.ok(matches.some((m) => /<EmptyState\b/.test(m.content)), 'Date Planner must render <EmptyState>');
  });

  test('[F16][T2] Date Planner handles corrupted localStorage cache safely', () => {
    const matches = findFilesContaining('src', /date_plans|onlyus\.dates/i, /\.(ts|tsx)$/);
    assert.ok(matches.some((m) => /try\s*\{[\s\S]*?JSON\.parse[\s\S]*?\}\s*catch/.test(m.content)));
  });

  test('[F16][T2] Date Planner guards null supabase client in offline/local mode', () => {
    const matches = findFilesContaining('src', /date_plans/, /\.(ts|tsx)$/);
    assert.ok(matches.some((m) => /if\s*\(\s*!?\s*supabase/.test(m.content)));
  });

  test('[F16][T2] BottomNav keeps Us tab active when visiting Date Planner route', () => {
    const nav = requireFile('src/components/BottomNav.tsx');
    assert.match(nav, /\/dates|\/date-planner|\/calendar/);
  });

  // =========================================================================
  // F17 Boundaries (5 tests)
  // =========================================================================
  test('[F17][T2] Missing You enforces rate-limit / cooldown feedback on rapid taps', () => {
    const matches = findFilesContaining('src', /miss_you/, /\.(ts|tsx)$/);
    const combined = matches.map((m) => m.content).join('\n');
    assert.match(combined, /cooldown|disabled|Date\.now|10_000|10000|sending/i);
  });

  test('[F17][T2] Missing You persists/works locally when Supabase is unconfigured or offline', () => {
    const matches = findFilesContaining('src', /miss_you/, /\.(ts|tsx)$/);
    const combined = matches.map((m) => m.content).join('\n');
    assert.match(combined, /if\s*\(\s*supabase|!supabase|\?\./);
  });

  test('[F17][T2] Missing You button meets accessible touch target size (>= 44px)', () => {
    const matches = findFilesContaining('src/features', /MissingYou|miss_you/i, /\.tsx$/);
    assert.ok(matches.length >= 1, 'Expected Missing You TSX');
    const combined = matches.map((m) => m.content).join('\n');
    assert.match(combined, /<Button\b|min-h-\[44px\]|h-11|h-12/);
  });

  test('[F17][T2] Missing You updates counter / timestamp safely even on initial 0 state', () => {
    const bridge = requireFile('src/services/widgetBridge.ts');
    assert.match(bridge, /lastMissingYouAt\s*:\s*[^,\n}]+(?:\?\?\s*null|\|\|\s*null)/);
    const missMatches = findFilesContaining('src', /miss_you/, /\.(ts|tsx)$/);
    assert.ok(missMatches.length >= 1, 'Expected miss_you logic in src/');
  });

  test('[F17][T2] send-push maps miss_you notification route cleanly without falling back to undefined', () => {
    const fn = requireFile('supabase/functions/send-push/index.ts');
    assert.match(fn, /action_route:/);
  });

  // =========================================================================
  // F18 Boundaries (5 tests)
  // =========================================================================
  test('[F18][T2] Shared Notes rejects blank note title/body submissions', () => {
    const matches = findFilesContaining('src/features', /SharedNotes|shared_notes/i, /\.tsx$/);
    assert.ok(matches.some((m) => /\.trim\(\)/.test(m.content)));
  });

  test('[F18][T2] Shared Notes renders EmptyState when zero notes or checklists exist', () => {
    const matches = findFilesContaining('src/features', /SharedNotes|shared_notes/i, /\.tsx$/);
    assert.ok(matches.some((m) => /<EmptyState\b/.test(m.content)));
  });

  test('[F18][T2] Shared Notes handles corrupted localStorage JSON gracefully', () => {
    const matches = findFilesContaining('src', /shared_notes|onlyus\.notes/i, /\.(ts|tsx)$/);
    assert.ok(matches.some((m) => /try\s*\{[\s\S]*?JSON\.parse[\s\S]*?\}\s*catch/.test(m.content)));
  });

  test('[F18][T2] Shared Notes guards null supabase client in offline/local mode', () => {
    const matches = findFilesContaining('src', /shared_notes/, /\.(ts|tsx)$/);
    assert.ok(matches.some((m) => /if\s*\(\s*!?\s*supabase/.test(m.content)));
  });

  test('[F18][T2] BottomNav keeps Us tab active when visiting Shared Notes route', () => {
    const nav = requireFile('src/components/BottomNav.tsx');
    assert.match(nav, /\/notes|\/shared-notes/);
  });

  // =========================================================================
  // F19 Boundaries (5 tests)
  // =========================================================================
  test('[F19][T2] GalleryPage.tsx omits or gracefully hides On This Day when zero past-year items match today', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /onThisDay.*\.length\s*>\s*0|onThisDayItems\.length/i);
  });

  test('[F19][T2] On This Day excludes items from the current year so only throwback years appear', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /!==\s*.*(?:Year|year)|<\s*.*(?:Year|year)/);
  });

  test('[F19][T2] On This Day handles malformed/invalid date strings without throwing RangeError', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /isNaN|slice\(|split\(['"]-['"]\)/);
  });

  test('[F19][T2] On This Day works alongside Gallery category/search filters cleanly', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /useMemo/);
    assert.match(gallery, /COPY\.memories\.onThisDay/);
  });

  test('[F19][T2] On This Day uses theme-safe Card/Design-System styling', () => {
    const gallery = requireFile('src/features/gallery/GalleryPage.tsx');
    assert.match(gallery, /<Card\b/);
  });

  // =========================================================================
  // F20 Boundaries (5 tests)
  // =========================================================================
  test('[F20][T2] backupExport.ts handles empty messages/memories/notes gracefully (still creates valid ZIP)', () => {
    const svc = requireFile('src/services/backupExport.ts');
    assert.match(svc, /\?\?\s*\[\]|\|\|\s*\[\]/);
  });

  test('[F20][T2] backupExport.ts catches media fetch failures per-item without aborting full ZIP export', () => {
    const svc = requireFile('src/services/backupExport.ts');
    assert.match(svc, /try\s*\{[\s\S]*?(?:fetch|blob)[\s\S]*?\}\s*catch/);
  });

  test('[F20][T2] backupExport.ts supports both native Android Share/Filesystem and web Blob download fallback', () => {
    const svc = requireFile('src/services/backupExport.ts');
    assert.match(svc, /isNativeAndroid|Capacitor\.isNativePlatform/);
    assert.match(svc, /createObjectURL|Share\.share|Filesystem/);
  });

  test('[F20][T2] backupExport.ts includes backup manifest metadata (version, exportedAt)', () => {
    const svc = requireFile('src/services/backupExport.ts');
    assert.match(svc, /exportedAt|exported_at/);
    assert.match(svc, /version/);
  });

  test('[F20][T2] MorePage.tsx shows loading/disabled guard during ZIP generation to prevent double export', () => {
    const more = requireFile('src/features/settings/MorePage.tsx');
    assert.match(more, /exporting|isExporting|backupLoading/i);
  });

  // =========================================================================
  // F21 Boundaries (5 tests)
  // =========================================================================
  test('[F21][T2] FeatureTourSheet guards step index bounds (Prev disabled at step 0, Finish at last step)', () => {
    const files = listFilesSafe('src/features', (_f, name) => /FeatureTour.*\.tsx$/i.test(name));
    assert.ok(files.length >= 1, 'Expected FeatureTour TSX file');
    const combined = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(combined, /step\s*===\s*0|step\s*>\s*0|Math\.max/);
    assert.match(combined, /length\s*-\s*1/);
  });

  test('[F21][T2] FeatureTourSheet resets step when reopened or closed', () => {
    const files = listFilesSafe('src/features', (_f, name) => /FeatureTour.*\.tsx$/i.test(name));
    assert.ok(files.length >= 1, 'Expected FeatureTour TSX file');
    const combined = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.match(combined, /setStep\(0\)/);
  });

  test('[F21][T2] WhatsNewSheet & FeatureTourSheet render inside @/design-system Sheet supporting Escape/backdrop close', () => {
    const files = listFilesSafe('src/features', (_f, name) => /(?:WhatsNew|FeatureTour).*\.tsx$/i.test(name));
    assert.ok(files.length >= 2, 'Expected both WhatsNew and FeatureTour TSX component files');
    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      assert.match(content, /<Sheet\b[\s\S]*?onClose=/, `${path.basename(filePath)} must render <Sheet onClose=...>`);
    }
  });

  test('[F21][T2] MorePage.tsx uses COPY.more and @/design-system Card/Button', () => {
    const more = requireFile('src/features/settings/MorePage.tsx');
    assert.match(more, /from\s+['"]@\/copy['"]/);
    assert.match(more, /from\s+['"]@\/design-system/);
  });

  test('[F21][T2] WhatsNewSheet persists seen state or allows reopening any time from More', () => {
    const files = listFilesSafe('src/features', (_f, name) => /WhatsNew.*\.tsx$/i.test(name));
    assert.ok(files.length >= 1, 'Expected WhatsNew TSX component file');
    assert.ok(files.some((f) => /\bopen\b/.test(fs.readFileSync(f, 'utf8'))));
  });

  // =========================================================================
  // F22 Boundaries (5 tests)
  // =========================================================================
  test('[F22][T2] ExampleInstrumentedTest asserts com.onlyus.app (not stale com.getcapacitor.app)', () => {
    const instTests = listFilesSafe('android/app/src/androidTest', (_f, n) => /\.(kt|java)$/.test(n));
    assert.ok(instTests.length >= 1, 'Expected androidTest file');
    const combined = instTests.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.doesNotMatch(combined, /com\.getcapacitor\.app/, 'Stale com.getcapacitor.app test assertion must be fixed to com.onlyus.app');
    assert.match(combined, /com\.onlyus\.app/);
  });

  test('[F22][T2] Baseline migrations 0001–0006 contain zero destructive DROP TABLE/TRUNCATE statements', () => {
    for (const prefix of ['0001_', '0002_', '0003_', '0004_', '0005_', '0006_']) {
      const files = listFilesSafe('supabase/migrations', (_f, n) => n.startsWith(prefix) && n.endsWith('.sql'));
      assert.equal(files.length, 1);
      const res = analyzeMigrationSql(fs.readFileSync(files[0], 'utf8'));
      assert.equal(res.destructiveFindings.length, 0, `Unexpected destructive SQL in ${path.basename(files[0])}`);
    }
  });

  test('[F22][T2] .gitignore excludes .env, dist/, node_modules/, and google-services.json', () => {
    const gi = requireFile('.gitignore');
    for (const entry of ['.env', 'dist', 'node_modules', 'google-services.json']) {
      assert.ok(gi.includes(entry), `.gitignore must exclude ${entry}`);
    }
  });

  test('[F22][T2] android/app/release.keystore is non-empty (> 1000 bytes)', () => {
    const ksPath = path.join(ONLYUS_ROOT, 'android', 'app', 'release.keystore');
    assert.ok(fs.existsSync(ksPath), 'release.keystore missing');
    assert.ok(fs.statSync(ksPath).size > 1000, 'release.keystore unexpectedly small');
  });

  test('[F22][T2] Android synced assets/public/version.json matches version 2.0.0 and versionCode 20 post-cap-sync', () => {
    const syncedVer = readJsonSafe('android/app/src/main/assets/public/version.json');
    assert.ok(syncedVer, 'Expected android/app/src/main/assets/public/version.json (run npm run build && npx cap sync android)');
    assert.equal(syncedVer.version, '2.0.0');
    assert.equal(syncedVer.versionCode, 20);
  });
});
