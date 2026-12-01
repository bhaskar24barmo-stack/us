import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Palette, RefreshCw, Shirt, Smile, Sparkles, User, X } from 'lucide-react';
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

type StudioTab = 'face' | 'hair' | 'style' | 'aura';

interface AvatarStudioModalProps {
  open: boolean;
  onClose: () => void;
  onApply?: (dataUrl: string, accentColor: string) => void;
}

const STORAGE_KEY = 'onlyus.avatar.config.v1';

export default function AvatarStudioModal({ open, onClose, onApply }: AvatarStudioModalProps) {
  const { profiles, currentUserRole, updateProfile } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];

  const [tab, setTab] = useState<StudioTab>('face');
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
      onApply(avatarDataUrl, accent);
    } else {
      updateProfile(role, {
        avatar_path: avatarDataUrl,
        accent_color: accent,
      });
    }
    onClose();
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, y: 36, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 28, scale: 0.97 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md glass-strong rounded-t-[32px] sm:rounded-[32px] p-5 sm:p-6 border border-white/15 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto no-scrollbar"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-white">Character Studio</h3>
              <p className="text-xs text-white/55">Appears across your profile, chat, and snaps</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRandomize}
                className="min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-white/85 flex items-center gap-1.5 transition-colors"
                title="Randomize character"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Randomize
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close studio"
                className="h-9 w-9 rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Live 3D-feel Preview */}
          <div className="flex flex-col items-center py-2">
            <motion.div
              key={avatarDataUrl}
              initial={{ scale: 0.94, opacity: 0.85 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className="relative h-32 w-32 rounded-full p-1 shadow-2xl"
              style={{
                background: AURA_THEMES[config.aura].css,
                boxShadow: `0 16px 40px -10px ${AURA_THEMES[config.aura].accent}88`,
              }}
            >
              <img
                src={avatarDataUrl}
                alt={`${me.display_name} character preview`}
                className="h-full w-full rounded-full object-cover"
              />
            </motion.div>
            <div className="mt-2.5 text-sm font-semibold text-white/95 tracking-tight">
              {me.display_name}
            </div>
          </div>

          {/* Studio Category Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-white/5 border border-white/10 text-xs font-medium">
            {[
              { id: 'face' as const, label: 'Face', icon: Smile },
              { id: 'hair' as const, label: 'Hair', icon: User },
              { id: 'style' as const, label: 'Outfit', icon: Shirt },
              { id: 'aura' as const, label: 'Aura', icon: Palette },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all min-h-[38px] ${
                    active ? 'bg-love-gradient text-white shadow-glow-pink font-semibold' : 'text-white/60 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Panels */}
          <div className="space-y-4 min-h-[168px]">
            {tab === 'face' && (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Skin Tone</div>
                  <div className="flex items-center justify-between gap-2">
                    {(Object.keys(SKIN_TONES) as SkinToneId[]).map((id) => {
                      const active = config.skin === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => patch({ skin: id })}
                          title={SKIN_TONES[id].label}
                          className={`h-9 w-9 rounded-full border-2 transition-transform flex items-center justify-center ${
                            active ? 'border-white scale-110 shadow-lg' : 'border-white/15 opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: SKIN_TONES[id].fill }}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-zinc-900" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Expression</div>
                  <div className="grid grid-cols-3 gap-2">
                    {EXPRESSIONS.map((exp) => (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => patch({ expression: exp.id })}
                        className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-all min-h-[38px] ${
                          config.expression === exp.id
                            ? 'bg-rose-500/20 border-rose-400/60 text-white'
                            : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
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
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Hairstyle</div>
                  <div className="grid grid-cols-2 gap-2">
                    {HAIR_STYLES.map((hs) => (
                      <button
                        key={hs.id}
                        type="button"
                        onClick={() => patch({ hair: hs.id })}
                        className={`py-2 px-3 rounded-xl text-xs font-medium border transition-all text-left min-h-[38px] ${
                          config.hair === hs.id
                            ? 'bg-rose-500/20 border-rose-400/60 text-white'
                            : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                        }`}
                      >
                        {hs.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Hair Color</div>
                  <div className="flex items-center justify-between gap-2">
                    {(Object.keys(HAIR_COLORS) as HairColorId[]).map((id) => {
                      const active = config.hairColor === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => patch({ hairColor: id })}
                          title={HAIR_COLORS[id].label}
                          className={`h-9 w-9 rounded-full border-2 transition-transform flex items-center justify-center ${
                            active ? 'border-white scale-110 shadow-lg' : 'border-white/15 opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: HAIR_COLORS[id].fill }}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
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
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Outfit</div>
                  <div className="grid grid-cols-2 gap-2">
                    {OUTFITS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => patch({ outfit: o.id })}
                        className={`py-2 px-3 rounded-xl text-xs font-medium border transition-all text-left min-h-[38px] ${
                          config.outfit === o.id
                            ? 'bg-rose-500/20 border-rose-400/60 text-white'
                            : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Wardrobe Color</div>
                    <div className="flex flex-wrap gap-2">
                      {OUTFIT_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => patch({ outfitColor: c })}
                          className={`h-7 w-7 rounded-full border-2 transition-transform ${
                            config.outfitColor === c ? 'border-white scale-110' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Accessory</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ACCESSORIES.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => patch({ accessory: acc.id })}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-all ${
                            config.accessory === acc.id
                              ? 'bg-rose-500/20 border-rose-400/60 text-white'
                              : 'bg-white/5 border-white/10 text-white/70'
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
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Background Studio Aura</div>
                <div className="grid grid-cols-2 gap-2.5">
                  {(Object.keys(AURA_THEMES) as AuraId[]).map((id) => {
                    const theme = AURA_THEMES[id];
                    const active = config.aura === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => patch({ aura: id })}
                        className={`p-3 rounded-2xl border flex items-center gap-3 transition-all text-left min-h-[48px] ${
                          active ? 'bg-white/15 border-white/50 shadow-lg' : 'bg-white/5 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <span
                          className="h-7 w-7 rounded-full shrink-0 border border-white/25 flex items-center justify-center"
                          style={{ background: theme.css }}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-white" />}
                        </span>
                        <span className="text-xs font-medium text-white">{theme.label}</span>
                      </button>
                    );
                  })}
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
            Save Character to Profile &amp; Snaps
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
