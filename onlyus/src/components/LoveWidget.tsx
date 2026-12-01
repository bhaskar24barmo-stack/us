import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, MessageSquareHeart, RefreshCw, Send } from 'lucide-react';
import { triggerHeartbeatHaptic } from '@/services/notifications';
import { useAppStore } from '@/stores/useAppStore';

const CONVERSATION_PROMPTS = [
  'What small moment from today brought you peace or made you smile?',
  'What is one memory of us that you never want to forget?',
  'If we had a free weekend right now, where would you want us to escape to?',
  'What is something new you would love for us to experience together this month?',
  'What song instantly reminds you of us when it comes on?',
  'What is one thing I did recently that made you feel truly appreciated?',
  'What are you looking forward to most in the next few weeks?',
];

export default function LoveWidget() {
  const { profiles, currentUserRole, sendMessage } = useAppStore();
  const role = currentUserRole ?? 'me';
  const partner = profiles[role === 'me' ? 'partner' : 'me'];

  const [promptIdx, setPromptIdx] = useState(() =>
    Math.floor(Math.random() * CONVERSATION_PROMPTS.length)
  );
  const [sentPing, setSentPing] = useState(false);

  function handleNextPrompt() {
    triggerHeartbeatHaptic();
    setPromptIdx((prev) => (prev + 1) % CONVERSATION_PROMPTS.length);
  }

  function handleSendPrompt() {
    triggerHeartbeatHaptic();
    sendMessage({
      kind: 'love_note',
      body: `Daily Prompt: "${CONVERSATION_PROMPTS[promptIdx]}" — What do you think, ${partner.display_name}?`,
    });
    setSentPing(true);
    setTimeout(() => setSentPing(false), 2500);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="glass-premium rounded-[26px] p-5 border border-white/10 relative overflow-hidden"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-rose-500/15 border border-rose-400/20 flex items-center justify-center">
            <MessageSquareHeart className="h-4 w-4 text-rose-400" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider text-white/75">
            Conversation Prompt
          </span>
        </div>
        <button
          type="button"
          onClick={handleNextPrompt}
          className="h-8 w-8 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors flex items-center justify-center"
          title="Next prompt"
          aria-label="Next prompt"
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
          transition={{ duration: 0.2 }}
          className="text-[15px] font-medium text-white/95 leading-relaxed mb-4 pl-3 border-l-2 border-rose-500/50"
        >
          {CONVERSATION_PROMPTS[promptIdx]}
        </motion.p>
      </AnimatePresence>

      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="text-xs text-white/50 truncate">
          Start a conversation with {partner.display_name}
        </span>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={handleSendPrompt}
          className="shrink-0 px-4 py-2 rounded-xl bg-love-gradient text-white text-xs font-semibold flex items-center gap-1.5 shadow-glow-pink min-h-[38px]"
        >
          {sentPing ? (
            <>
              <Check className="h-3.5 w-3.5" /> Sent
            </>
          ) : (
            <>
              <Send className="h-3.5 w-3.5" /> Send to Chat
            </>
          )}
        </motion.button>
      </div>
    </motion.div>
  );
}
