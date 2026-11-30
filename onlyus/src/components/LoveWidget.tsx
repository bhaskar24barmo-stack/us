import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Heart, Zap, RefreshCw } from 'lucide-react';
import { triggerHeartbeatHaptic } from '@/services/notifications';
import { useAppStore } from '@/stores/useAppStore';

const LOVE_PROMPTS = [
  "What made you smile today?",
  "What is your favorite memory of us?",
  "If we could teleport right now, where would we go?",
  "What is one thing you love about me most?",
  "Send a quick kiss emoji! 💋",
  "How can I make your day sweeter today?",
  "What song reminds you of us?",
  "Describe our love in three words."
];

export default function LoveWidget() {
  const { profiles, currentUserRole, sendMessage } = useAppStore();
  const role = currentUserRole ?? 'me';
  const partner = profiles[role === 'me' ? 'partner' : 'me'];

  const [promptIdx, setPromptIdx] = useState(0);
  const [sentPing, setSentPing] = useState(false);

  useEffect(() => {
    // Pick a random prompt once mounted
    setPromptIdx(Math.floor(Math.random() * LOVE_PROMPTS.length));
  }, []);

  function handleNextPrompt() {
    triggerHeartbeatHaptic();
    setPromptIdx((prev) => (prev + 1) % LOVE_PROMPTS.length);
  }

  function handleSendPrompt() {
    triggerHeartbeatHaptic();
    sendMessage({
      kind: 'love_note',
      body: `✨ Love Question: "${LOVE_PROMPTS[promptIdx]}" — What do you think, ${partner.display_name}? ❤️`
    });
    setSentPing(true);
    setTimeout(() => setSentPing(false), 2500);
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-premium rounded-[28px] p-4 border border-rose-glow/20 relative overflow-hidden shadow-xl"
    >
      <div className="absolute -right-8 -top-8 w-24 h-24 bg-rose-500/10 rounded-full blur-xl pointer-events-none" />

      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-rose-500/15 border border-rose-400/20">
            <Sparkles className="h-4 w-4 text-rose-300" />
          </div>
          <span className="text-xs font-bold text-white/90">Daily Love Spark</span>
        </div>
        <button
          type="button"
          onClick={handleNextPrompt}
          className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors"
          title="Shuffle prompt"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.p
          key={promptIdx}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          className="text-sm font-medium text-white/95 my-2 italic pl-1 border-l-2 border-rose-400/50"
        >
          &ldquo;{LOVE_PROMPTS[promptIdx]}&rdquo;
        </motion.p>
      </AnimatePresence>

      <div className="flex items-center justify-between pt-1">
        <span className="text-[10px] text-white/50">
          Share this thought with {partner.display_name}
        </span>
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={handleSendPrompt}
          className="px-3.5 py-1.5 rounded-xl bg-love-gradient text-white text-xs font-semibold flex items-center gap-1.5 shadow-glow-pink"
        >
          {sentPing ? (
            <>
              <Heart className="h-3.5 w-3.5 fill-white" /> Sent!
            </>
          ) : (
            <>
              <Zap className="h-3.5 w-3.5 fill-white" /> Ask Partner
            </>
          )}
        </motion.button>
      </div>
    </motion.div>
  );
}
