import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Sparkles, User, Palette, RefreshCw } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { triggerHeartbeatHaptic } from '@/services/notifications';

// Curated modern Bitmoji-style avatar seeds & background gradients
const AVATAR_SEEDS = [
  'Midnight', 'Luna', 'Felix', 'Bella', 'Leo', 'Milo', 
  'Chloe', 'Oliver', 'Zoe', 'Jasper', 'Nova', 'Kai', 
  'Maya', 'Aria', 'Sora', 'River'
];

const GRADIENT_PRESETS = [
  { name: 'Rose Romance', bg: 'linear-gradient(135deg, #f43f5e, #8b5cf6)', color: '#f43f5e' },
  { name: 'Aurora Glow', bg: 'linear-gradient(135deg, #06b6d4, #3b82f6)', color: '#06b6d4' },
  { name: 'Sunset Silk', bg: 'linear-gradient(135deg, #f59e0b, #ec4899)', color: '#f59e0b' },
  { name: 'Emerald Velvet', bg: 'linear-gradient(135deg, #10b981, #047857)', color: '#10b981' },
  { name: 'Cosmic Violet', bg: 'linear-gradient(135deg, #a855f7, #6366f1)', color: '#a855f7' },
  { name: 'Noir Platinum', bg: 'linear-gradient(135deg, #374151, #111827)', color: '#4b5563' },
];

export default function AvatarStudioModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profiles, currentUserRole, updateProfile } = useAppStore();
  const role = currentUserRole ?? 'me';
  const me = profiles[role];

  const [selectedSeed, setSelectedSeed] = useState(AVATAR_SEEDS[0]);
  const [selectedPreset, setSelectedPreset] = useState(GRADIENT_PRESETS[0]);
  const [moodTag, setMoodTag] = useState(me.status_text || 'Connected');

  if (!open) return null;

  const previewAvatarUrl = `https://api.dicebear.com/7.x/bottts/svg?seed=${selectedSeed}&backgroundColor=transparent`;

  function handleSaveAvatar() {
    triggerHeartbeatHaptic();
    updateProfile(role, {
      avatar_path: previewAvatarUrl,
      accent_color: selectedPreset.color,
      status_text: moodTag.trim() || 'In Love',
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xl animate-fade-in">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="w-full max-w-sm glass-premium rounded-[32px] p-6 border border-white/20 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-love-gradient text-white shadow-glow-pink">
              <Sparkles className="h-4 w-4" />
            </div>
            <h3 className="text-base font-bold text-white tracking-tight">Design Snap Avatar</h3>
          </div>
          <button
            onClick={onClose}
            className="text-xs text-white/50 hover:text-white px-2 py-1 rounded-lg bg-white/5"
          >
            Close
          </button>
        </div>

        {/* Live 3D Avatar Preview */}
        <div className="flex flex-col items-center justify-center py-4 relative">
          <div
            className="h-28 w-28 rounded-full p-2.5 shadow-2xl border-2 border-white/30 relative flex items-center justify-center transition-all duration-300"
            style={{ background: selectedPreset.bg }}
          >
            <img
              src={previewAvatarUrl}
              alt="Avatar preview"
              className="h-full w-full object-contain filter drop-shadow-lg"
            />
          </div>
          <span className="text-xs font-semibold text-white/90 mt-2.5 tracking-wide">
            {me.display_name}&apos;s Character
          </span>
        </div>

        {/* Character Style Selection */}
        <div className="space-y-2">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" /> Pick Character
          </label>
          <div className="grid grid-cols-4 gap-2 max-h-36 overflow-y-auto no-scrollbar p-1">
            {AVATAR_SEEDS.map((seed) => {
              const active = selectedSeed === seed;
              return (
                <button
                  key={seed}
                  type="button"
                  onClick={() => {
                    triggerHeartbeatHaptic();
                    setSelectedSeed(seed);
                  }}
                  className={`h-14 rounded-2xl p-1 border transition-all flex items-center justify-center ${
                    active
                      ? 'bg-white/20 border-rose-glow shadow-glow-pink scale-105'
                      : 'bg-white/5 border-white/10 hover:border-white/25'
                  }`}
                >
                  <img
                    src={`https://api.dicebear.com/7.x/bottts/svg?seed=${seed}&backgroundColor=transparent`}
                    alt={seed}
                    className="h-10 w-10 object-contain"
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Aura & Color Theme */}
        <div className="space-y-2">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5" /> Mood Aura
          </label>
          <div className="flex gap-2 justify-between">
            {GRADIENT_PRESETS.map((p) => {
              const active = selectedPreset.name === p.name;
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => {
                    triggerHeartbeatHaptic();
                    setSelectedPreset(p);
                  }}
                  className={`h-9 w-9 rounded-full border-2 transition-transform flex items-center justify-center ${
                    active ? 'scale-110 border-white shadow-lg' : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                  style={{ background: p.bg }}
                  title={p.name}
                >
                  {active && <Check className="h-4 w-4 text-white drop-shadow" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Save Button */}
        <button
          type="button"
          onClick={handleSaveAvatar}
          className="w-full py-3.5 rounded-2xl bg-love-gradient text-white text-xs font-bold shadow-glow-pink active:scale-98 transition-transform tracking-wide"
        >
          Apply to Profile &amp; Snaps ✨
        </button>
      </motion.div>
    </div>
  );
}
