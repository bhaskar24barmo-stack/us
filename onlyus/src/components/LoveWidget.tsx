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
    <div className="surface-card rounded-[24px] p-5 relative overflow-hidden">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center">
            <MessageSquareHeart className="h-4 w-4 text-[var(--accent-primary)]" />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Conversation Prompt
          </span>
        </div>
        <button
          type="button"
          onClick={handleNextPrompt}
          className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-xl surface-sunken text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center justify-center"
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
          transition={{ duration: 0.18 }}
          className="font-serif-love text-xl leading-snug text-[var(--text-primary)] mb-4 pl-3.5 border-l-2 border-[var(--accent-primary)]"
        >
          {CONVERSATION_PROMPTS[promptIdx]}
        </motion.p>
      </AnimatePresence>

      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="text-xs text-[var(--text-muted)] truncate">
          Share this question with {partner.display_name}
        </span>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={handleSendPrompt}
          className="shrink-0 px-4 py-2 rounded-xl bg-love-gradient text-white text-xs font-semibold flex items-center gap-1.5 min-h-[44px]"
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
    </div>
  );
}
