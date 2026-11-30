// @vitest-environment jsdom
import { act, createElement, type ComponentType } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { COPY } from '@/copy';
import GalleryPage from '@/features/gallery/GalleryPage';
import MorePage from '@/features/settings/MorePage';
import { useAppStore } from '@/stores/useAppStore';
import { getPreferencesStore, renderIntoDom } from './setup';

function setControlValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

type AnyModule = Record<string, unknown>;
const srcModules = import.meta.glob('../../../src/**/*.{ts,tsx}') as Record<
  string,
  () => Promise<AnyModule>
>;

async function loadModuleMatching(patterns: RegExp[]): Promise<AnyModule | null> {
  const paths = Object.keys(srcModules).sort();
  for (const pat of patterns) {
    const found = paths.find((p) => pat.test(p));
    if (found) {
      return await srcModules[found]();
    }
  }
  return null;
}

function pickCallable(mod: AnyModule, names: string[]): ((...args: unknown[]) => unknown) | null {
  for (const name of names) {
    if (typeof mod[name] === 'function') {
      return mod[name] as (...args: unknown[]) => unknown;
    }
  }
  return null;
}

function pickComponent(mod: AnyModule, names: string[]): ComponentType<Record<string, unknown>> | null {
  if (typeof mod.default === 'function') {
    return mod.default as ComponentType<Record<string, unknown>>;
  }
  for (const name of names) {
    if (typeof mod[name] === 'function') {
      return mod[name] as ComponentType<Record<string, unknown>>;
    }
  }
  return null;
}

describe('Behavioral E2E — Couple Features, Widget Bridge, ZIP Export & Discovery (F15–F21)', () => {
  it('[F20] backupExport generates a readable ZIP archive containing JSON manifests and media entries', async () => {
    const mod = await loadModuleMatching([/services\/backupExport\.ts$/]);
    expect(mod, 'Expected src/services/backupExport.ts to exist').not.toBeNull();

    const JSZipModule = await import('jszip');
    const JSZip = JSZipModule.default;

    useAppStore.getState().resetDemoData();
    useAppStore.getState().addMemory({
      title: 'Beach Sunset',
      date: '2025-05-01',
      note: 'Golden hour',
      image_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      favorite: true,
    });

    const buildZipFn = pickCallable(mod!, [
      'buildCoupleBackupZip',
      'createBackupZip',
      'generateBackupZip',
      'exportCoupleBackup',
      'exportBackupToZip',
    ]);
    expect(buildZipFn, 'Expected a ZIP generator/export function in backupExport.ts').not.toBeNull();

    const result = await buildZipFn!({ download: false, share: false });
    const zipInput =
      result instanceof Blob || result instanceof Uint8Array || result instanceof ArrayBuffer
        ? result
        : (result as Record<string, unknown> | undefined)?.blob ??
          (result as Record<string, unknown> | undefined)?.zipBlob ??
          (result as Record<string, unknown> | undefined)?.data;

    expect(zipInput, 'backupExport function should return Blob/Uint8Array/ArrayBuffer or { blob }').toBeDefined();

    const loaded = await JSZip.loadAsync(zipInput as Blob | Uint8Array | ArrayBuffer);
    const fileNames = Object.keys(loaded.files);
    expect(fileNames.some((n) => n.endsWith('.json'))).toBe(true);

    const jsonFiles = fileNames.filter((n) => n.endsWith('.json'));
    const jsonText = await loaded.files[jsonFiles[0]].async('string');
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    expect(parsed).toBeTypeOf('object');
  });

  it('[F20] backupExport handles empty collections without failing and still yields a valid ZIP', async () => {
    const mod = await loadModuleMatching([/services\/backupExport\.ts$/]);
    expect(mod, 'Expected src/services/backupExport.ts to exist').not.toBeNull();

    const JSZip = (await import('jszip')).default;
    useAppStore.getState().resetDemoData();
    useAppStore.setState({
      messages: [],
      calls: [],
      world: { ...useAppStore.getState().world, memories: [], loveLetters: [], timeline: [] },
    });

    const buildZipFn = pickCallable(mod!, [
      'buildCoupleBackupZip',
      'createBackupZip',
      'generateBackupZip',
      'exportCoupleBackup',
      'exportBackupToZip',
    ]);
    expect(buildZipFn).not.toBeNull();

    const result = await buildZipFn!({ download: false, share: false });
    const zipInput =
      result instanceof Blob || result instanceof Uint8Array || result instanceof ArrayBuffer
        ? result
        : (result as Record<string, unknown> | undefined)?.blob ??
          (result as Record<string, unknown> | undefined)?.zipBlob ??
          (result as Record<string, unknown> | undefined)?.data;

    const loaded = await JSZip.loadAsync(zipInput as Blob | Uint8Array | ArrayBuffer);
    expect(Object.keys(loaded.files).length).toBeGreaterThan(0);
  });

  it('[F15] widgetBridge serializes onlyus_widget_state JSON to @capacitor/preferences with null-safe defaults', async () => {
    const mod = await loadModuleMatching([/services\/widgetBridge\.ts$/]);
    expect(mod, 'Expected src/services/widgetBridge.ts to exist').not.toBeNull();

    const syncFn = pickCallable(mod!, ['syncWidgetState', 'updateWidgetState', 'pushWidgetState']);
    expect(syncFn, 'Expected syncWidgetState/updateWidgetState export in widgetBridge.ts').not.toBeNull();

    useAppStore.getState().resetDemoData();
    await syncFn!();

    const raw = getPreferencesStore().get('onlyus_widget_state');
    expect(raw, 'Expected onlyus_widget_state key written to Preferences').toBeDefined();
    const payload = JSON.parse(raw!) as Record<string, unknown>;

    expect(typeof payload.daysTogether).toBe('number');
    expect(typeof payload.partnerName).toBe('string');
    expect(typeof payload.myName).toBe('string');
    expect(payload).toHaveProperty('partnerMood');
    expect(payload).toHaveProperty('lastMissingYouAt');
    expect(payload).toHaveProperty('nextCountdownTitle');
    expect(typeof payload.updatedAt).toBe('string');
  });

  it('[F16] Shared Date Planner renders EmptyState when empty and creates/persists a planned date', async () => {
    const mod = await loadModuleMatching([
      /features\/couple\/DatePlannerPage\.tsx$/,
      /features\/couple\/.*DatePlanner.*\.tsx$/,
    ]);
    expect(mod, 'Expected DatePlannerPage component').not.toBeNull();

    const DatePlanner = pickComponent(mod!, ['DatePlannerPage']);
    expect(DatePlanner).not.toBeNull();

    useAppStore.getState().resetDemoData();
    const { container, unmount } = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(DatePlanner!))
    );

    expect(container.textContent).toMatch(/no .*date|plan .*date|empty/i);

    const inputs = Array.from(container.querySelectorAll('input'));
    expect(inputs.length).toBeGreaterThan(0);

    const titleInput =
      inputs.find((i) => !i.type || i.type === 'text' || i.type === 'search') ?? inputs[0];
    const dateInput = inputs.find((i) => i.type === 'date');

    await act(async () => {
      setControlValue(titleInput, 'Stargazing Picnic');
      if (dateInput) setControlValue(dateInput, '2027-02-14');
    });

    const form = container.querySelector('form');
    const submitBtn =
      (container.querySelector('button[type="submit"]') as HTMLButtonElement | null) ??
      Array.from(container.querySelectorAll('button')).find((b) =>
        /add|save|plan|create/i.test(b.textContent || '')
      );

    await act(async () => {
      if (form) {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      } else if (submitBtn) {
        submitBtn.click();
      }
    });

    expect(container.textContent).toContain('Stargazing Picnic');
    await unmount();

    // Verify persistence across re-mount
    const remount = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(DatePlanner!))
    );
    expect(remount.container.textContent).toContain('Stargazing Picnic');
    await remount.unmount();
  });

  it('[F17] Missing You action triggers miss_you ping and updates widget state timestamp', async () => {
    const btnMod = await loadModuleMatching([
      /features\/couple\/MissingYouButton\.tsx$/,
      /services\/coupleFeatures\.ts$/,
    ]);
    expect(btnMod, 'Expected MissingYouButton.tsx or coupleFeatures.ts').not.toBeNull();

    useAppStore.getState().resetDemoData();
    const sendFn = pickCallable(btnMod!, ['sendMissingYouPing', 'triggerMissingYou']);
    if (sendFn) {
      await act(async () => {
        await sendFn();
      });
      const raw = getPreferencesStore().get('onlyus_widget_state');
      expect(raw, 'Expected widget state written on Missing You ping').toBeDefined();
      const parsed = JSON.parse(raw!) as Record<string, unknown>;
      expect(parsed.lastMissingYouAt).not.toBeNull();
    } else {
      const MissingYouBtn = pickComponent(btnMod!, ['MissingYouButton']);
      expect(MissingYouBtn).not.toBeNull();
      const { container, unmount } = await renderIntoDom(
        createElement(MemoryRouter, null, createElement(MissingYouBtn!))
      );
      const button = container.querySelector('button');
      expect(button).not.toBeNull();
      const beforeText = container.textContent || '';
      const beforeNotifs = useAppStore.getState().notifications.length;
      const beforeToasts = useAppStore.getState().toasts.length;

      await act(async () => {
        button!.click();
      });

      const raw = getPreferencesStore().get('onlyus_widget_state');
      const widgetUpdated = Boolean(raw && (JSON.parse(raw) as Record<string, unknown>).lastMissingYouAt !== null);
      const domChanged =
        (container.textContent || '') !== beforeText || button!.disabled;
      const storeUpdated =
        useAppStore.getState().notifications.length > beforeNotifs ||
        useAppStore.getState().toasts.length > beforeToasts;

      expect(
        widgetUpdated || domChanged || storeUpdated,
        'Clicking MissingYouButton must update widget state, DOM feedback/cooldown, or store notifications'
      ).toBe(true);
      await unmount();
    }
  });

  it('[F18] Shared Notes / Lists renders EmptyState when empty and creates/persists a shared note', async () => {
    const mod = await loadModuleMatching([
      /features\/couple\/SharedNotesPage\.tsx$/,
      /features\/couple\/.*SharedNotes.*\.tsx$/,
    ]);
    expect(mod, 'Expected SharedNotesPage component').not.toBeNull();

    const SharedNotes = pickComponent(mod!, ['SharedNotesPage']);
    expect(SharedNotes).not.toBeNull();

    useAppStore.getState().resetDemoData();
    const { container, unmount } = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(SharedNotes!))
    );

    expect(container.textContent).toMatch(/no .*note|empty|first note/i);

    const textInputs = Array.from(
      container.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"])')
    );
    const textareas = Array.from(container.querySelectorAll<HTMLTextAreaElement>('textarea'));
    expect(textInputs.length + textareas.length).toBeGreaterThan(0);

    await act(async () => {
      if (textInputs[0]) setControlValue(textInputs[0], 'Date Night Checklist');
      if (textInputs[1]) setControlValue(textInputs[1], 'Strawberries and candles');
      if (textareas[0]) setControlValue(textareas[0], 'Strawberries and candles');
    });

    const form = container.querySelector('form');
    const submitBtn =
      (container.querySelector('button[type="submit"]') as HTMLButtonElement | null) ??
      Array.from(container.querySelectorAll('button')).find((b) =>
        /add|save|create/i.test(b.textContent || '')
      );

    await act(async () => {
      if (form) {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      } else if (submitBtn) {
        submitBtn.click();
      }
    });

    const expectedText = textInputs[0] ? 'Date Night Checklist' : 'Strawberries and candles';
    expect(container.textContent).toContain(expectedText);
    await unmount();

    // Verify persistence across re-mount
    const remount = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(SharedNotes!))
    );
    expect(remount.container.textContent).toContain(expectedText);
    await remount.unmount();
  });

  it('[F19] GalleryPage renders On This Day throwback for matching MM-DD from prior year and hides when none match', async () => {
    useAppStore.getState().resetDemoData();
    const now = new Date();
    const priorYear = now.getFullYear() - 1;
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');

    useAppStore.setState({
      messages: [],
      world: {
        ...useAppStore.getState().world,
        memories: [
          {
            id: 'otd-1',
            title: 'Anniversary Walk',
            date: `${priorYear}-${mm}-${dd}`,
            note: 'Last year today',
            image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            favorite: true,
            created_by: 'me',
          },
        ],
      },
    });

    const withMatch = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(GalleryPage))
    );
    expect(withMatch.container.textContent).toContain(COPY.memories.onThisDay);
    expect(withMatch.container.textContent).toContain('Anniversary Walk');
    await withMatch.unmount();

    // Now test zero matching items (only current year memory)
    useAppStore.setState({
      world: {
        ...useAppStore.getState().world,
        memories: [
          {
            id: 'today-1',
            title: 'Today Snap',
            date: `${now.getFullYear()}-${mm}-${dd}`,
            note: 'This year',
            image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            favorite: false,
            created_by: 'me',
          },
        ],
      },
    });

    const withoutMatch = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(GalleryPage))
    );
    expect(withoutMatch.container.textContent).not.toContain(COPY.memories.onThisDay);
    await withoutMatch.unmount();
  });

  it('[F21] MorePage exposes What\'s New sheet and multi-step Feature Tour covering v2 features', async () => {
    useAppStore.getState().resetDemoData();

    const whatsNewMod = await loadModuleMatching([/WhatsNewSheet\.tsx$/]);
    const tourMod = await loadModuleMatching([/FeatureTourSheet\.tsx$/, /FeatureTour\.tsx$/]);
    expect(whatsNewMod, 'Expected WhatsNewSheet.tsx').not.toBeNull();
    expect(tourMod, 'Expected FeatureTourSheet.tsx / FeatureTour.tsx').not.toBeNull();

    const { container, unmount } = await renderIntoDom(
      createElement(MemoryRouter, null, createElement(MorePage, { onOpenNotifications: () => {} }))
    );

    expect(container.textContent).toMatch(/What['’]s New/i);
    expect(container.textContent).toMatch(/Feature Tour/i);

    const WhatsNew = pickComponent(whatsNewMod!, ['WhatsNewSheet']);
    const wnMount = await renderIntoDom(
      createElement(WhatsNew!, { open: true, onClose: () => {} })
    );
    expect(wnMount.container.textContent).toMatch(/2\.0|Cream|Outbox|Keyboard|Widget/i);
    await wnMount.unmount();

    const Tour = pickComponent(tourMod!, ['FeatureTourSheet', 'FeatureTour']);
    const tourMount = await renderIntoDom(
      createElement(Tour!, { open: true, onClose: () => {} })
    );
    const nextBtn = Array.from(tourMount.container.querySelectorAll('button')).find((b) =>
      /next/i.test(b.textContent || '')
    );
    expect(nextBtn, 'Feature Tour should render Next button').toBeDefined();
    await act(async () => {
      nextBtn!.click();
    });
    await tourMount.unmount();
    await unmount();
  });
});
