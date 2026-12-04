import { Check, Copy, Download, Heart, RefreshCw, Share2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/design-system/Button';
import { buildPairShareUrl } from '@/lib/pairing';
import { generateQrMatrix } from '@/lib/qr';
import { DEFAULT_ACCENT_COLOR, THEME_META, TOKENS } from '@/design-system/tokens';

interface QrCodeCardProps {
  pairCode: string;
  expiresAt?: string | null;
  onRegenerate?: () => void;
  regenerating?: boolean;
}

export default function QrCodeCard({
  pairCode,
  expiresAt,
  onRegenerate,
  regenerating = false,
}: QrCodeCardProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const shareUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : 'https://onlyus-nu.vercel.app';
    return buildPairShareUrl(pairCode, origin);
  }, [pairCode]);

  const matrix = useMemo(() => generateQrMatrix(shareUrl), [shareUrl]);

  const remainingLabel = useMemo(() => {
    if (!expiresAt) return '15:00 valid';
    const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
    const m = Math.floor(diff / 60);
    const s = diff % 60;
    return diff === 0 ? 'Expired' : `${m}:${String(s).padStart(2, '0')} left`;
  }, [expiresAt, nowMs]);

  async function copyCode() {
    try {
      await navigator.clipboard?.writeText(pairCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  }

  async function shareInvite() {
    const text = `Join our private ONLYUS space. Scan or enter code: ${pairCode}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'ONLYUS Invite', text, url: shareUrl });
        return;
      } catch {
        // fallback to link copy
      }
    }
    await copyLink();
  }

  function downloadQrCardPng() {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 780;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = THEME_META.dark.bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = DEFAULT_ACCENT_COLOR;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    ctx.fillStyle = TOKENS.colors.dark.textPrimary;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ONLYUS PRIVATE INVITE', canvas.width / 2, 86);

    const qrBox = 420;
    const qrX = (canvas.width - qrBox) / 2;
    const qrY = 126;
    ctx.fillStyle = TOKENS.colors.cream.surface;
    ctx.fillRect(qrX, qrY, qrBox, qrBox);

    const quietMods = 2;
    const total = matrix.size + quietMods * 2;
    const cell = qrBox / total;
    ctx.fillStyle = THEME_META.dark.bgHex;
    for (let r = 0; r < matrix.size; r += 1) {
      for (let c = 0; c < matrix.size; c += 1) {
        if (!matrix.modules[r][c]) continue;
        ctx.fillRect(qrX + (c + quietMods) * cell, qrY + (r + quietMods) * cell, cell + 0.4, cell + 0.4);
      }
    }

    ctx.fillStyle = TOKENS.colors.dark.textPrimary;
    ctx.font = 'bold 38px monospace';
    ctx.fillText(pairCode, canvas.width / 2, 620);

    ctx.fillStyle = TOKENS.colors.dark.textSecondary;
    ctx.font = '20px sans-serif';
    ctx.fillText('Scan with ONLYUS to request partner connection', canvas.width / 2, 675);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `onlyus-qr-${pairCode.toLowerCase()}.png`;
    a.click();
  }

  const quiet = 2;
  const totalSize = matrix.size + quiet * 2;
  const centerStart = Math.floor(totalSize / 2) - 3;
  const centerEnd = Math.floor(totalSize / 2) + 3;

  return (
    <div className="pro-frame-card rounded-[24px] p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
            Private QR Invite
          </div>
          <div className="font-mono text-lg sm:text-xl font-bold tracking-wider text-[var(--text-primary)] mt-0.5">
            {pairCode}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[11px] font-semibold tabular-nums">
            {remainingLabel}
          </span>
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={regenerating}
              aria-label="Generate fresh QR code"
              className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-xl surface-sunken border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <RefreshCw className={`h-4 w-4 ${regenerating ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Crisp High-Contrast QR Container */}
      <div className="flex justify-center">
        <div className="relative p-3.5 rounded-[22px] bg-white shadow-[0_12px_36px_rgba(0,0,0,0.28)] ring-2 ring-[var(--accent-primary)]/35">
          <svg
            viewBox={`0 0 ${totalSize} ${totalSize}`}
            className="w-44 h-44 sm:w-48 sm:h-48 block text-neutral-950"
            role="img"
            aria-label={`Scannable QR code for pairing code ${pairCode}`}
          >
            <rect width={totalSize} height={totalSize} fill="white" />
            {matrix.modules.map((row, r) =>
              row.map((dark, c) => {
                if (!dark) return null;
                const xr = r + quiet;
                const xc = c + quiet;
                if (xr >= centerStart && xr <= centerEnd && xc >= centerStart && xc <= centerEnd) {
                  return null;
                }
                return <rect key={`${r}-${c}`} x={xc} y={xr} width={1.03} height={1.03} rx={0.18} fill="currentColor" />;
              })
            )}
          </svg>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="h-9 w-9 rounded-xl bg-love-gradient flex items-center justify-center shadow-md ring-2 ring-white">
              <Heart className="h-4 w-4 text-white fill-white" />
            </div>
          </div>
        </div>
      </div>

      <p className="text-xs text-center text-[var(--text-muted)] leading-relaxed">
        Partner scans this QR or enters <span className="font-mono font-semibold text-[var(--text-primary)]">{pairCode}</span>. You approve before they enter.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={copyCode} className="w-full gap-1.5">
          {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copiedCode ? 'Copied' : 'Code'}</span>
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={copyLink} className="w-full gap-1.5">
          {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copiedLink ? 'Copied' : 'Link'}</span>
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={downloadQrCardPng} className="w-full gap-1.5">
          <Download className="h-3.5 w-3.5" />
          <span>Save PNG</span>
        </Button>
        <Button type="button" variant="primary" size="sm" onClick={shareInvite} className="w-full gap-1.5">
          <Share2 className="h-3.5 w-3.5" />
          <span>Share</span>
        </Button>
      </div>
    </div>
  );
}
