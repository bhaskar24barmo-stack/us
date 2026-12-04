import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Heart, Palette, RefreshCw, Shirt, Smile, Sparkles, User, X } from 'lucide-react';
import { AURA_RINGS } from '@/design-system/tokens';
import {
  ACCESSORIES,
  AURA_THEMES,
  buildAvatarSvgDataUrl,
  DEFAULT_AVATAR_CONFIG,
  EXPRESSIONS,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_COLORS,
  OUTFITS,
  SKIN_TONES,
  type AuraId,
  type AvatarConfig,
  type HairColorId,
  type SkinToneId,
} from '@/lib/avatarSvg';
import { triggerHeartbeatHaptic } from '@/services/notifications';
import { useAppStore } from '@/stores/useAppStore';
import type { AuraRingId } from '@/types/models';

type StudioTab = 'face' | 'hair' | 'style' | 'aura';

interface AvatarStudioModalProps {
  open: boolean;
  onClose: () => void;
  onApply?: (dataUrl: string, accentColor: string, auraRing?: AuraRingId) => void;
}

const STORAGE_KEY = 'onlyus.avatar.config.v1';

export default function AvatarStudioModal({ open, onClose, onApply }: AvatarStudioModalProps) {
  const { profiles, currentUserRole, updateProfile, connectionStatus } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];

  const [tab, setTab] = useState<StudioTab>('face');
  const [selectedRing, setSelectedRing] = useState<AuraRingId>(me.aura_ring ?? 'heartbeat');
  const [config, setConfig] = useState<AvatarConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...DEFAULT_AVATAR_CONFIG, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_AVATAR_CONFIG;
  });

  const avatarDataUrl = useMemo(() => buildAvatarSvgDataUrl(config), [config]);

  if (!open) return null;

  function patch(partial: Partial<AvatarConfig>) {
    triggerHeartbeatHaptic();
    setConfig((prev) => ({ ...prev, ...partial }));
  }

  function handleRandomize() {
    triggerHeartbeatHaptic();
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const skins = Object.keys(SKIN_TONES) as SkinToneId[];
    const hairColors = Object.keys(HAIR_COLORS) as HairColorId[];
    const auras = Object.keys(AURA_THEMES) as AuraId[];
    setConfig({
      skin: pick(skins),
      hair: pick(HAIR_STYLES).id,
      hairColor: pick(hairColors),
      expression: pick(EXPRESSIONS).id,
      outfit: pick(OUTFITS).id,
      outfitColor: pick(OUTFIT_COLORS),
      accessory: pick(ACCESSORIES).id,
      aura: pick(auras),
    });
  }

  function handleSave() {
    triggerHeartbeatHaptic();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore
    }
    const accent = AURA_THEMES[config.aura].accent;
    if (onApply) {
      onApply(avatarDataUrl, accent, selectedRing);
    } else {
      updateProfile(role, {
        avatar_path: avatarDataUrl,
        accent_color: accent,
        aura_ring: selectedRing,
      });
    }
    onClose();
  }

  const ringClass =
    selectedRing === 'golden'
      ? 'bg-gradient-to-tr from-amber-300 via-yellow-500 to-orange-400'
      : selectedRing === 'celestial'
      ? 'bg-gradient-to-tr from-sky-400 via-indigo-400 to-fuchsia-500'
      : selectedRing === 'flame'
      ? 'bg-gradient-to-tr from-orange-500 via-amber-400 to-rose-500'
      : selectedRing === 'rose'
      ? 'bg-[var(--accent-primary)]'
      : selectedRing === 'none'
      ? 'bg-[var(--border-strong)]'
      : 'bg-gradient-to-tr from-rose-500 via-pink-400 to-violet-500';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, y: 36, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 28, scale: 0.97 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md pro-frame-card rounded-t-[32px] sm:rounded-[32px] p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto no-scrollbar"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                Pro Character Studio
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Portrait, outfit &amp; outer frame ring
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRandomize}
                className="min-h-[44px] px-3.5 rounded-xl surface-sunken border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-colors"
                title="Randomize character"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Randomize
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close studio"
                className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-xl surface-sunken border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Sculpted Pro Preview Stage */}
          <div className="rounded-[22px] surface-sunken border border-[var(--border-subtle)] p-4 flex flex-col items-center">
            <motion.div
              key={`${avatarDataUrl}-${selectedRing}`}
              initial={{ scale: 0.95, opacity: 0.9 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className={`relative rounded-full p-[3px] shadow-2xl ${ringClass}`}
            >
              <div className="rounded-full p-[3px] bg-[var(--surface-canvas)]">
                <div
                  className="h-28 w-28 sm:h-32 sm:w-32 rounded-full overflow-hidden p-0.5"
                  style={{
                    background: AURA_THEMES[config.aura].css,
                  }}
                >
                  <img
                    src={avatarDataUrl}
                    alt={`${me.display_name} character preview`}
                    className="h-full w-full rounded-full object-cover"
                  />
                </div>
              </div>
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-strong)] text-[10px] font-semibold text-[var(--text-primary)] flex items-center gap-1 whitespace-nowrap shadow-md">
                <Heart className="h-3 w-3 text-[var(--accent-primary)] fill-[var(--accent-primary)]" />
                {connectionStatus === 'connected' ? 'Linked' : 'Character'}
              </span>
            </motion.div>
            <div className="mt-4 text-sm font-semibold text-[var(--text-primary)] tracking-tight">
              {me.display_name}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {AURA_RINGS.find((r) => r.id === selectedRing)?.label} Ring &middot; {AURA_THEMES[config.aura].label}
            </div>
          </div>

          {/* Studio Category Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl surface-sunken border border-[var(--border-subtle)] text-xs font-medium">
            {[
              { id: 'face' as const, label: 'Face', icon: Smile },
              { id: 'hair' as const, label: 'Hair', icon: User },
              { id: 'style' as const, label: 'Outfit', icon: Shirt },
              { id: 'aura' as const, label: 'Frame', icon: Palette },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all min-h-[44px] ${
                    active
                      ? 'bg-love-gradient text-white shadow-glow-pink font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Panels */}
          <div className="space-y-4 min-h-[176px]">
            {tab === 'face' && (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Skin Tone</div>
                  <div className="flex items-center justify-between gap-1.5">
                    {(Object.keys(SKIN_TONES) as SkinToneId[]).map((id) => {
                      const active = config.skin === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => patch({ skin: id })}
                          aria-label={SKIN_TONES[id].label}
                          title={SKIN_TONES[id].label}
                          className={`min-h-[44px] min-w-[44px] h-11 w-11 rounded-full border-2 transition-transform flex items-center justify-center ${
                            active ? 'border-[var(--text-primary)] scale-105 shadow-lg' : 'border-[var(--border-subtle)] opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: SKIN_TONES[id].fill }}
                        >
                          {active && <Check className="h-4 w-4 text-zinc-900" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Expression</div>
                  <div className="grid grid-cols-3 gap-2">
                    {EXPRESSIONS.map((exp) => (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => patch({ expression: exp.id })}
                        className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-all min-h-[44px] ${
                          config.expression === exp.id
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                            : 'surface-card border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {exp.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'hair' && (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Hairstyle</div>
                  <div className="grid grid-cols-2 gap-2">
                    {HAIR_STYLES.map((hs) => (
                      <button
                        key={hs.id}
                        type="button"
                        onClick={() => patch({ hair: hs.id })}
                        className={`py-2 px-3 rounded-xl text-xs font-medium border transition-all text-left min-h-[44px] ${
                          config.hair === hs.id
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                            : 'surface-card border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {hs.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Hair Color</div>
                  <div className="flex items-center justify-between gap-1.5">
                    {(Object.keys(HAIR_COLORS) as HairColorId[]).map((id) => {
                      const active = config.hairColor === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => patch({ hairColor: id })}
                          aria-label={HAIR_COLORS[id].label}
                          title={HAIR_COLORS[id].label}
                          className={`min-h-[44px] min-w-[44px] h-11 w-11 rounded-full border-2 transition-transform flex items-center justify-center ${
                            active ? 'border-[var(--text-primary)] scale-105 shadow-lg' : 'border-[var(--border-subtle)] opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: HAIR_COLORS[id].fill }}
                        >
                          {active && <Check className="h-4 w-4 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {tab === 'style' && (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Outfit</div>
                  <div className="grid grid-cols-2 gap-2">
                    {OUTFITS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => patch({ outfit: o.id })}
                        className={`py-2 px-3 rounded-xl text-xs font-medium border transition-all text-left min-h-[44px] ${
                          config.outfit === o.id
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                            : 'surface-card border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Wardrobe Color</div>
                    <div className="flex flex-wrap gap-2">
                      {OUTFIT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Outfit color ${c}`}
                          onClick={() => patch({ outfitColor: c })}
                          className={`min-h-[44px] min-w-[44px] h-11 w-11 rounded-full border-2 transition-transform ${
                            config.outfitColor === c ? 'border-[var(--text-primary)] scale-105' : 'border-[var(--border-subtle)]'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Accessory</div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {ACCESSORIES.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => patch({ accessory: acc.id })}
                          className={`min-h-[44px] py-1.5 px-3 rounded-xl text-xs font-medium border transition-all ${
                            config.accessory === acc.id
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                              : 'surface-card border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {acc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {tab === 'aura' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Outer Portrait Frame</div>
                  <div className="grid grid-cols-2 gap-2">
                    {AURA_RINGS.map((ring) => {
                      const active = selectedRing === ring.id;
                      return (
                        <button
                          key={ring.id}
                          type="button"
                          onClick={() => setSelectedRing(ring.id)}
                          className={`min-h-[44px] p-2.5 rounded-xl border text-left transition-all ${
                            active
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                              : 'surface-card border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <div className="text-xs">{ring.label}</div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate">{ring.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Studio Backdrop</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(AURA_THEMES) as AuraId[]).map((id) => {
                      const theme = AURA_THEMES[id];
                      const active = config.aura === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => patch({ aura: id })}
                          className={`p-2.5 rounded-2xl border flex items-center gap-2.5 transition-all text-left min-h-[44px] ${
                            active
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)] font-semibold'
                              : 'surface-card border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <span
                            className="h-7 w-7 rounded-full shrink-0 border border-white/25 flex items-center justify-center"
                            style={{ background: theme.css }}
                          >
                            {active && <Check className="h-3.5 w-3.5 text-white" />}
                          </span>
                          <span className="text-xs">{theme.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Save Button */}
          <button
            type="button"
            onClick={handleSave}
            className="w-full py-3.5 rounded-2xl bg-love-gradient text-white text-sm font-semibold shadow-glow-pink active:scale-[0.98] transition-transform flex items-center justify-center gap-2 min-h-[48px]"
          >
            <Sparkles className="h-4 w-4" />
            Save Pro Character
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
