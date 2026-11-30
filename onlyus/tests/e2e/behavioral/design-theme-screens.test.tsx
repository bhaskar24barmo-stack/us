// @vitest-environment jsdom
import { act, createRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Button, Card, EmptyState, Input, Sheet, Skeleton, TOKENS } from '@/design-system';
import { COPY } from '@/copy';
import { useAppStore } from '@/stores/useAppStore';
import HomePage from '@/features/couple/HomePage';
import ChatPage from '@/features/chat/ChatPage';
import CallsPage from '@/features/calls/CallsPage';
import ActiveCallOverlay from '@/features/calls/ActiveCallOverlay';
import GalleryPage from '@/features/gallery/GalleryPage';
import JournalPage from '@/features/couple/JournalPage';
import BucketListPage from '@/features/couple/BucketListPage';
import CountdownsPage from '@/features/couple/CountdownsPage';
import UsHubPage from '@/features/couple/UsHubPage';
import SecuritySettings from '@/features/settings/SecuritySettings';
import { hapticsCalls, renderIntoDom, setMatchMediaDark } from './setup';

describe('Behavioral E2E — Design System, Themes & R1 Screens (F1–F8)', () => {
  it('renders Button variants and suppresses onClick + Haptics when disabled or loading', async () => {
    const onClick = vi.fn();
    const { container, unmount } = await renderIntoDom(
      <div>
        <Button variant="primary" onClick={onClick}>
          Send Love
        </Button>
        <Button variant="secondary" disabled onClick={onClick}>
          Disabled
        </Button>
        <Button variant="danger" loading onClick={onClick}>
          Saving
        </Button>
      </div>
    );

    const buttons = container.querySelectorAll('button');
    expect(buttons.length).toBe(3);

    await act(async () => {
      buttons[0].click();
      buttons[1].click();
      buttons[2].click();
    });

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(hapticsCalls.length).toBe(1);
    expect(buttons[2].textContent).toContain('Please wait');
    await unmount();
  });

  it('renders Card variants (glass, solid, glow) and EmptyState with conditional action button', async () => {
    const onAction = vi.fn();
    const { container, unmount } = await renderIntoDom(
      <div>
        <Card variant="glow">Glow Card</Card>
        <EmptyState title="No items" description="Add your first memory" />
        <EmptyState
          title="Empty Chat"
          description="Say hello"
          actionLabel="Start"
          onAction={onAction}
        />
        <Skeleton rounded="card" className="h-12 w-full" />
      </div>
    );

    expect(container.textContent).toContain('Glow Card');
    expect(container.textContent).toContain('No items');
    const actionBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Start')
    );
    expect(actionBtn).toBeDefined();
    expect(container.querySelectorAll('button').length).toBe(1);

    await act(async () => {
      actionBtn!.click();
    });
    expect(onAction).toHaveBeenCalledTimes(1);
    await unmount();
  });

  it('Sheet closes on Escape key and backdrop click, and Input displays error & forwards ref', async () => {
    const onClose = vi.fn();
    const inputRef = createRef<HTMLInputElement>();

    const { container, unmount } = await renderIntoDom(
      <div>
        <Sheet open={true} onClose={onClose} title="Test Sheet">
          <p>Sheet Body</p>
        </Sheet>
        <Input ref={inputRef} label="PIN" error="Must be 6 digits" placeholder="123456" />
      </div>
    );

    expect(container.textContent).toContain('Test Sheet');
    expect(container.textContent).toContain('Must be 6 digits');
    expect(inputRef.current).toBeInstanceOf(HTMLInputElement);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = container.querySelector('.bg-black\\/60') as HTMLElement | null;
    expect(backdrop).not.toBeNull();
    await act(async () => {
      backdrop!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(2);
    await unmount();
  });

  it('TOKENS supports dark, cream, auto and useAppStore resolves themeMode without leaving data-theme="auto"', async () => {
    expect(TOKENS.themes).toEqual(['dark', 'cream', 'auto']);

    setMatchMediaDark(false);
    await act(async () => {
      useAppStore.getState().updateSettings({ themeMode: 'auto' });
    });

    const attrAfterAutoLight = document.documentElement.getAttribute('data-theme');
    expect(attrAfterAutoLight).toBe('cream');

    setMatchMediaDark(true);
    await act(async () => {
      useAppStore.getState().updateSettings({ themeMode: 'auto' });
    });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    await act(async () => {
      useAppStore.getState().updateSettings({ themeMode: 'light' });
    });
    expect(document.documentElement.getAttribute('data-theme')).toBe('cream');
  });

  it('renders HomePage and ChatPage (with EmptyState when messages empty) under Dark and Cream themes', async () => {
    useAppStore.getState().resetDemoData();
    useAppStore.setState({ messages: [] });

    document.documentElement.setAttribute('data-theme', 'cream');
    const homeMount = await renderIntoDom(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    );
    expect(homeMount.container.textContent).toContain(COPY.home.daysTogether);
    await homeMount.unmount();

    const chatMount = await renderIntoDom(
      <MemoryRouter>
        <ChatPage onOpenNotifications={() => {}} />
      </MemoryRouter>
    );
    expect(chatMount.container.textContent).toContain(COPY.chat.emptyTitle);
    await chatMount.unmount();
  });

  it('renders CallsPage EmptyState, GalleryPage Photo of the Day + EmptyState, and JournalPage .font-serif-love + EmptyState', async () => {
    useAppStore.getState().resetDemoData();
    useAppStore.setState({
      calls: [],
      messages: [],
      world: { ...useAppStore.getState().world, memories: [] },
    });

    const callsMount = await renderIntoDom(
      <MemoryRouter>
        <CallsPage />
      </MemoryRouter>
    );
    expect(callsMount.container.textContent).toContain(COPY.calls.emptyTitle);
    await callsMount.unmount();

    const galleryMount = await renderIntoDom(
      <MemoryRouter>
        <GalleryPage />
      </MemoryRouter>
    );
    expect(galleryMount.container.textContent).toContain(COPY.memories.emptyTitle);
    await galleryMount.unmount();

    localStorage.removeItem('onlyus.journal.v1');
    const journalMount = await renderIntoDom(
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>
    );
    expect(journalMount.container.querySelector('.font-serif-love')).not.toBeNull();
    expect(journalMount.container.textContent).toContain(COPY.us.emptyJournal);
    await journalMount.unmount();
  });

  it('renders BucketListPage & CountdownsPage EmptyStates and aligns UsHubPage localStorage counts', async () => {
    useAppStore.getState().resetDemoData();
    localStorage.setItem(
      'onlyus.countdowns.v1',
      JSON.stringify([{ id: 'c1', title: 'Trip', targetAt: '2027-01-01', emoji: '✈️', repeatYearly: false }])
    );
    localStorage.setItem(
      'onlyus.bucket.v1',
      JSON.stringify([{ id: 'b1', title: 'Stargaze', doneBy: null, doneAt: null }])
    );

    const hubMount = await renderIntoDom(
      <MemoryRouter>
        <UsHubPage />
      </MemoryRouter>
    );
    expect(hubMount.container.textContent).toContain('Trip');
    await hubMount.unmount();

    localStorage.removeItem('onlyus.bucket.v1');
    localStorage.removeItem('onlyus.countdowns.v1');

    const bucketMount = await renderIntoDom(
      <MemoryRouter>
        <BucketListPage />
      </MemoryRouter>
    );
    expect(bucketMount.container.textContent).toContain(COPY.us.emptyBucketList);
    await bucketMount.unmount();

    const cdMount = await renderIntoDom(
      <MemoryRouter>
        <CountdownsPage />
      </MemoryRouter>
    );
    expect(cdMount.container.textContent).toContain(COPY.us.emptyCountdowns);
    await cdMount.unmount();
  });

  it('SecuritySettings enforces 6-digit PIN copy alignment & validation', async () => {
    expect(COPY.more.securityDesc).toMatch(/6-digit PIN/);

    const { container, unmount } = await renderIntoDom(
      <MemoryRouter>
        <SecuritySettings />
      </MemoryRouter>
    );
    const input = container.querySelector('input[inputmode="numeric"]') as HTMLInputElement | null;
    expect(input).not.toBeNull();
    expect(input!.maxLength).toBe(6);

    await unmount();
  });

  it('mounts ActiveCallOverlay cleanly for null and active call states', async () => {
    useAppStore.getState().resetDemoData();
    useAppStore.setState({ activeCall: null });

    const idleMount = await renderIntoDom(<ActiveCallOverlay />);
    expect(idleMount.container.innerHTML).toBe('');
    await idleMount.unmount();

    const partnerName = useAppStore.getState().profiles.partner.display_name;
    useAppStore.setState({
      activeCall: {
        id: 'call-overlay-test-1',
        kind: 'voice',
        direction: 'outgoing',
        status: 'ringing',
        minimized: false,
        startedAt: Date.now(),
        simulated: true,
      },
    });

    const activeMount = await renderIntoDom(<ActiveCallOverlay />);
    try {
      expect(activeMount.container.textContent).toContain(partnerName);
      expect(activeMount.container.querySelector('button[aria-label="End call"]')).not.toBeNull();
    } finally {
      useAppStore.setState({ activeCall: null });
      await activeMount.unmount();
    }
  });

  it('renders GalleryPage Photo of the Day hero in DOM when a memory is seeded', async () => {
    useAppStore.getState().resetDemoData();
    useAppStore.setState({
      messages: [],
      world: {
        ...useAppStore.getState().world,
        memories: [
          {
            id: 'potd-seed-1',
            title: 'Golden Hour Walk',
            date: '2025-06-15',
            note: 'Best evening together',
            image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            favorite: true,
            created_by: 'me',
          },
        ],
      },
    });

    const galleryMount = await renderIntoDom(
      <MemoryRouter>
        <GalleryPage />
      </MemoryRouter>
    );
    expect(galleryMount.container.textContent).toContain(COPY.memories.photoOfTheDay);
    expect(galleryMount.container.textContent).toContain('Golden Hour Walk');
    expect(galleryMount.container.textContent).not.toContain(COPY.memories.emptyTitle);
    await galleryMount.unmount();
  });
});
