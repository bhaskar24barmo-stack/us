import { Camera, CheckCircle2, Clock, QrCode, RefreshCw, ShieldAlert, Sparkles, Upload, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import CoupleBridgeCard from '@/components/CoupleBridgeCard';
import QrCodeCard from '@/components/QrCodeCard';
import { Button } from '@/design-system/Button';
import { useAuth } from '@/features/auth/authStore';
import { subscribePairHandshake } from '@/services/pairingFlow';
import { useAppStore } from '@/stores/useAppStore';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

interface CoupleConnectionHubProps {
  onConnected?: () => void;
  compact?: boolean;
}

export default function CoupleConnectionHub({ onConnected, compact = false }: CoupleConnectionHubProps) {
  const { session } = useAuth();
  const {
    currentUserRole,
    profiles,
    pairCode,
    connectionStatus,
    inviteExpiresAt,
    pendingRequest,
    hydrateConnectionFromServer,
    generatePairingInvite,
    sendConnectionRequest,
    receiveConnectionRequest,
    approveConnectionRequest,
    declineConnectionRequest,
    disconnectCouple,
  } = useAppStore();

  const role = currentUserRole ?? 'me';
  const partnerRole = role === 'me' ? 'partner' : 'me';
  const me = profiles[role];
  const partner = profiles[partnerRole];

  const [mode, setMode] = useState<'invite' | 'join'>('invite');
  const [joinInput, setJoinInput] = useState('');
  const [generating, setGenerating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [approving, setApproving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement | null>(null);
  const autoInviteStartedRef = useRef(false);

  const handshakeRef = useRef<ReturnType<typeof subscribePairHandshake> | null>(null);

  // Sync authoritative connection state from Supabase on mount
  useEffect(() => {
    void hydrateConnectionFromServer(true);
  }, [hydrateConnectionFromServer]);

  // Lightweight polling fallback while waiting for incoming request or partner approval
  useEffect(() => {
    if (!session || (connectionStatus !== 'invite_ready' && connectionStatus !== 'request_sent')) return;
    const timer = setInterval(() => {
      void hydrateConnectionFromServer(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [session, connectionStatus, hydrateConnectionFromServer]);

  // Auto-generate invite on first open if user selects Invite tab while unpaired
  useEffect(() => {
    if (mode === 'invite' && !pairCode && connectionStatus === 'unpaired' && !autoInviteStartedRef.current) {
      autoInviteStartedRef.current = true;
      void generatePairingInvite()
        .then((res) => {
          if (res.error) setStatusError(res.error);
        })
        .finally(() => {
          autoInviteStartedRef.current = false;
        });
    }
  }, [mode, pairCode, connectionStatus, generatePairingInvite]);

  // Subscribe to fast broadcast handshake accelerator whenever pairCode is active
  useEffect(() => {
    if (!pairCode) return;
    const sub = subscribePairHandshake(pairCode, me.id, (event) => {
      if (event.type === 'pair:request') {
        if (!session) {
          receiveConnectionRequest(event.request);
        } else {
          void hydrateConnectionFromServer(true);
        }
      } else if (event.type === 'pair:approved') {
        if (!session) {
          void approveConnectionRequest({
            display_name: event.approverName,
            avatar_path: event.approverAvatar ?? null,
            avatar_emoji: event.approverEmoji,
          });
        } else {
          void hydrateConnectionFromServer(true);
        }
        setStatusNotice(`Connected with ${event.approverName}`);
        onConnected?.();
      } else if (event.type === 'pair:declined') {
        void declineConnectionRequest();
        setStatusError('Your partner declined the connection request.');
      }
    });
    handshakeRef.current = sub;
    return () => {
      sub.unsubscribe();
      handshakeRef.current = null;
    };
  }, [
    pairCode,
    me.id,
    session,
    hydrateConnectionFromServer,
    receiveConnectionRequest,
    approveConnectionRequest,
    declineConnectionRequest,
    onConnected,
  ]);

  // Notify parent when DB realtime transitions connectionStatus to connected while modal is open
  const prevStatusRef = useRef(connectionStatus);
  useEffect(() => {
    if (prevStatusRef.current !== 'connected' && connectionStatus === 'connected') {
      setStatusNotice(`Connected with ${partner.display_name}`);
      onConnected?.();
    }
    prevStatusRef.current = connectionStatus;
  }, [connectionStatus, partner.display_name, onConnected]);

  // Stop camera stream on unmount or scanner close
  useEffect(() => {
    if (!scannerOpen) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      return;
    }

    let cancelled = false;
    let rafId = 0;

    async function startCameraScanner() {
      setStatusError(null);
      const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
      if (!navigator.mediaDevices?.getUserMedia || !Detector) {
        setStatusError('Live QR camera scan is unavailable in this browser. Upload a QR screenshot or paste the code below.');
        setScannerOpen(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new Detector({ formats: ['qr_code'] });

        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes.find((c) => Boolean(c.rawValue))?.rawValue;
            if (raw) {
              setJoinInput(raw);
              setScannerOpen(false);
              await handleJoinSubmit(undefined, raw);
              return;
            }
          } catch {
            // frame detect retry
          }
          rafId = requestAnimationFrame(() => void tick());
        };
        rafId = requestAnimationFrame(() => void tick());
      } catch {
        setStatusError('Camera permission denied. Paste your partner code or upload a QR image below.');
        setScannerOpen(false);
      }
    }

    void startCameraScanner();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerOpen]);

  async function handleRegenerate() {
    setStatusError(null);
    setGenerating(true);
    try {
      const res = await generatePairingInvite();
      if (res.error) setStatusError(res.error);
    } finally {
      setGenerating(false);
    }
  }

  async function handleJoinSubmit(e?: React.FormEvent, explicitValue?: string) {
    e?.preventDefault();
    const candidate = explicitValue ?? joinInput;
    setStatusError(null);
    setStatusNotice(null);
    setJoining(true);
    try {
      const res = await sendConnectionRequest(candidate);
      if (!res.ok || !res.code) {
        setStatusError(res.error ?? 'Could not connect using that code.');
        return;
      }

      if (res.status === 'connected') {
        setStatusNotice('Characters connected cleanly.');
        onConnected?.();
        return;
      }

      const req = {
        id: res.requestId ?? `req-${Date.now()}`,
        code: res.code,
        requesterId: me.id,
        fromName: me.display_name,
        fromAvatar: me.avatar_path,
        fromEmoji: me.avatar_emoji,
        fromBio: me.bio,
        requestedAt: new Date().toISOString(),
      };
      // Broadcast approval request over Realtime to partner's device as fast accelerator
      const live = subscribePairHandshake(res.code, me.id, () => {});
      await live.sendSignal({ type: 'pair:request', request: req });
      setTimeout(() => live.unsubscribe(), 1200);
      setStatusNotice(`Connection request sent to ${res.code}. Waiting for partner approval.`);
    } finally {
      setJoining(false);
    }
  }

  async function handleQrImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusError(null);
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Detector) {
      setStatusError('QR image decoding is unsupported in this browser. Paste the code directly.');
      return;
    }
    try {
      const bmp = await createImageBitmap(file);
      const detector = new Detector({ formats: ['qr_code'] });
      const results = await detector.detect(bmp);
      const raw = results.find((r) => Boolean(r.rawValue))?.rawValue;
      if (!raw) {
        setStatusError('No valid ONLYUS QR code found in that image.');
        return;
      }
      setJoinInput(raw);
      await handleJoinSubmit(undefined, raw);
    } catch {
      setStatusError('Could not read QR code from that image.');
    }
  }

  async function handleRefreshStatus() {
    if (refreshing) return;
    setRefreshing(true);
    setStatusError(null);
    try {
      await hydrateConnectionFromServer(true);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleApprove() {
    if (approving) return;
    setStatusError(null);
    setApproving(true);
    try {
      const code = pendingRequest?.code || pairCode;
      const res = await approveConnectionRequest();
      if (!res.ok) {
        setStatusError(res.error ?? 'Could not approve connection request.');
        return;
      }
      if (handshakeRef.current && code) {
        void handshakeRef.current.sendSignal({
          type: 'pair:approved',
          code,
          approverName: me.display_name,
          approverAvatar: me.avatar_path,
          approverEmoji: me.avatar_emoji,
        });
      }
      setStatusNotice('Characters connected cleanly.');
      onConnected?.();
    } finally {
      setApproving(false);
    }
  }

  async function handleDecline() {
    const code = pendingRequest?.code || pairCode;
    await declineConnectionRequest();
    if (handshakeRef.current && code) {
      void handshakeRef.current.sendSignal({ type: 'pair:declined', code });
    }
    setStatusError(null);
  }

  function handleSimulateIncomingApproval() {
    const code = pairCode;
    if (!code) return;
    receiveConnectionRequest({
      id: `req-${Date.now()}`,
      code,
      fromName: partner.display_name || 'Your Partner',
      fromAvatar: partner.avatar_path,
      fromEmoji: partner.avatar_emoji || '💖',
      fromBio: partner.bio,
      requestedAt: new Date().toISOString(),
    });
  }

  return (
    <div className="space-y-4">
      <CoupleBridgeCard
        me={me}
        partner={partner}
        connectionStatus={connectionStatus}
        pairCode={pairCode}
        pendingRequest={pendingRequest}
        onApproveRequest={() => void handleApprove()}
        onDeclineRequest={() => void handleDecline()}
      />

      {/* Mode Switcher */}
      {connectionStatus !== 'connected' && (
        <div className="grid grid-cols-2 gap-2 p-1 rounded-[16px] surface-sunken border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => {
              setMode('invite');
              setScannerOpen(false);
            }}
            className={`min-h-[44px] rounded-[12px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'invite'
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-primary)]/45 shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <QrCode className="h-4 w-4" /> Create QR &amp; Code
          </button>
          <button
            type="button"
            onClick={() => setMode('join')}
            className={`min-h-[44px] rounded-[12px] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'join'
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-primary)]/45 shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Camera className="h-4 w-4" /> Scan / Enter Code
          </button>
        </div>
      )}

      {statusError && (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--text-danger)]/40 px-3.5 py-2.5 text-xs text-[var(--text-danger)] flex items-center gap-2"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="rounded-2xl bg-[var(--semantic-success)]/12 border border-[var(--semantic-success)]/35 px-3.5 py-2.5 text-xs text-[var(--semantic-success)] flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {connectionStatus !== 'connected' && mode === 'invite' && pairCode && (
        <div className="space-y-3">
          <QrCodeCard
            pairCode={pairCode}
            senderName={me.display_name}
            expiresAt={inviteExpiresAt}
            onRegenerate={handleRegenerate}
            regenerating={generating}
          />
          {session && connectionStatus === 'invite_ready' && (
            <div className="flex items-center justify-between gap-2 rounded-2xl surface-card border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--text-muted)]">Waiting for partner to scan or send request…</span>
              <button
                type="button"
                onClick={() => void handleRefreshStatus()}
                disabled={refreshing}
                className="text-[var(--accent-primary)] font-semibold flex items-center gap-1 shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? 'Checking…' : 'Refresh'}
              </button>
            </div>
          )}

          {!compact && !session && connectionStatus !== 'approval_pending' && (
            <div className="rounded-2xl surface-card border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
                  <span>Testing Approval Flow?</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                  Preview how your partner’s approval request appears in local mode.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleSimulateIncomingApproval}
                className="shrink-0"
              >
                Preview Request
              </Button>
            </div>
          )}
        </div>
      )}

      {connectionStatus !== 'connected' && mode === 'join' && (
        <div className="pro-frame-card rounded-[24px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setScannerOpen((v) => !v)}
              className="flex-1 gap-1.5"
            >
              <Camera className="h-4 w-4 text-[var(--accent-primary)]" />
              {scannerOpen ? 'Close Camera' : 'Scan Partner QR'}
            </Button>
            <input
              ref={qrImageInputRef}
              type="file"
              accept="image/*"
              onChange={handleQrImageUpload}
              className="hidden"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => qrImageInputRef.current?.click()}
              className="flex-1 gap-1.5"
            >
              <Upload className="h-4 w-4" />
              Upload QR Image
            </Button>
          </div>

          {scannerOpen && (
            <div className="relative rounded-2xl overflow-hidden border border-[var(--accent-primary)]/50 bg-black aspect-square max-h-64 mx-auto">
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
              <div className="pointer-events-none absolute inset-6 border-2 border-white/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </div>
          )}

          <form onSubmit={handleJoinSubmit} className="space-y-3">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Enter Partner Code or Paste Invite Link
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="ONLYUS-XXXXXX"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-[12px] surface-sunken border border-[var(--border-strong)] text-sm font-mono tracking-wider text-[var(--text-primary)] uppercase outline-none focus:border-[var(--accent-primary)]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={joining}
                disabled={!joinInput.trim()}
                className="shrink-0"
              >
                Request Link
              </Button>
            </div>
          </form>

          {connectionStatus === 'request_sent' && (
            <div className="rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-primary)]/35 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Clock className="h-4 w-4 text-[var(--accent-primary)] animate-pulse shrink-0" />
                <span>Waiting for {partner.display_name || 'your partner'} to approve…</span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                Your devices will link automatically the moment they tap Approve &amp; Connect.
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRefreshStatus()}
                  loading={refreshing}
                  className="flex-1 gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Check Status
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={disconnectCouple}
                  className="flex-1"
                >
                  Cancel Request
                </Button>
                {!session && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      void approveConnectionRequest();
                      onConnected?.();
                    }}
                    className="flex-1"
                  >
                    Confirm Local Link
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {connectionStatus === 'connected' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={disconnectCouple}
            className="min-h-[44px] px-3 text-xs text-[var(--text-muted)] hover:text-[var(--text-danger)] flex items-center gap-1.5 transition-colors"
          >
            <XCircle className="h-3.5 w-3.5" /> Unlink &amp; Generate New Invite
          </button>
        </div>
      )}
    </div>
  );
}
