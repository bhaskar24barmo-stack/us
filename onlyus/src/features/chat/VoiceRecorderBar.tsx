import { motion } from 'framer-motion';
import { Mic, Pause, Play, Send, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface VoiceRecorderBarProps {
  onSend: (url: string, durationSec: number, blob?: Blob) => void;
  onCancel: () => void;
}

const DEFAULT_LEVELS = Array.from({ length: 18 }, () => 0.18);

export default function VoiceRecorderBar({ onSend, onCancel }: VoiceRecorderBarProps) {
  const [status, setStatus] = useState<'requesting' | 'recording' | 'preview' | 'error'>('requesting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [levels, setLevels] = useState<number[]>(DEFAULT_LEVELS);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let rafId = 0;
    let audioCtx: AudioContext | null = null;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setStatus('error');
        setErrorMsg('Voice recording is not supported in this browser.');
        return;
      }
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // Prefer WebM/Ogg Opus on Chrome/Android/Desktop; fall back to MP4 for iOS Safari
        const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(
          (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)
        );
        const rec = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
        recorderRef.current = rec;
        chunksRef.current = [];

        rec.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        rec.onstop = () => {
          if (rafId) cancelAnimationFrame(rafId);
          if (audioCtx) void audioCtx.close().catch(() => {});
          const resolvedMime = rec.mimeType || preferredMime || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: resolvedMime });
          if (blob.size <= 0) {
            setStatus('error');
            setErrorMsg('No audio captured. Hold or speak slightly longer and try again.');
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          setRecordedBlob(blob);
          const url = URL.createObjectURL(blob);
          setAudioUrl(url);
          setStatus('preview');
          stream.getTracks().forEach((t) => t.stop());
        };

        if (typeof AudioContext !== 'undefined') {
          try {
            audioCtx = new AudioContext();
            void audioCtx.resume().catch(() => {});
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 64;
            source.connect(analyser);
            const bins = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (!active) return;
              analyser.getByteFrequencyData(bins);
              const nextBars = Array.from({ length: 18 }, (_, i) => {
                const raw = bins[i % bins.length] || 0;
                return Math.max(0.16, Math.min(1, raw / 140));
              });
              setLevels(nextBars);
              rafId = requestAnimationFrame(tick);
            };
            tick();
          } catch {
            // Keep default animated meter if AudioContext fails
          }
        }

        rec.start(250);
        setStatus('recording');
        timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
      } catch (err) {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Microphone permission denied.');
      }
    }

    void start();
    return () => {
      active = false;
      if (timer) clearInterval(timer);
      if (rafId) cancelAnimationFrame(rafId);
      if (audioCtx) void audioCtx.close().catch(() => {});
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  }

  function handleDiscard() {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    onCancel();
  }

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.volume = 1;
      el.playbackRate = speed;
      void el.play().then(
        () => setPlaying(true),
        () => setPlaying(false)
      );
    }
  }

  function cycleSpeed() {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  if (status === 'error') {
    return (
      <div className="glass-strong rounded-2xl p-3 flex items-center justify-between gap-3 border border-rose-500/30">
        <div className="flex items-center gap-2 text-xs text-rose-200">
          <Mic className="h-4 w-4 text-rose-glow shrink-0" />
          <span>{errorMsg}</span>
        </div>
        <button onClick={onCancel} className="text-xs px-3 py-1.5 rounded-xl bg-white/10">
          Close
        </button>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-strong rounded-2xl px-3.5 py-2.5 flex items-center gap-3 border border-rose-glow/30"
    >
      <button
        type="button"
        onClick={handleDiscard}
        aria-label="Delete voice note"
        className="h-9 w-9 rounded-full bg-white/5 hover:bg-rose-500/20 flex items-center justify-center text-white/70 hover:text-rose-300"
      >
        <Trash2 className="h-4 w-4" />
      </button>

      {status === 'recording' || status === 'requesting' ? (
        <>
          <span className="h-2.5 w-2.5 rounded-full bg-rose-glow animate-ping" />
          <div className="flex-1 flex items-center gap-1 h-6 overflow-hidden">
            {levels.map((lvl, i) => (
              <span
                key={i}
                style={{ height: `${Math.round(lvl * 100)}%` }}
                className="w-1 rounded-full bg-love-gradient transition-[height] duration-75"
              />
            ))}
          </div>
          <span className="text-xs font-mono text-rose-soft">{fmt(seconds)}</span>
          <button
            type="button"
            onClick={stopRecording}
            aria-label="Stop recording"
            className="h-9 w-9 rounded-full bg-rose-glow text-white flex items-center justify-center shadow-glow-pink"
          >
            <Square className="h-3.5 w-3.5 fill-white" />
          </button>
        </>
      ) : (
        <>
          {audioUrl && (
            <audio
              ref={audioRef}
              src={audioUrl}
              playsInline
              onEnded={() => setPlaying(false)}
              className="hidden"
            />
          )}
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="h-9 w-9 rounded-full bg-white/10 flex items-center justify-center text-white"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <div className="flex-1 text-xs text-white/80">Voice note • {fmt(seconds)}</div>
          <button
            type="button"
            onClick={cycleSpeed}
            className="px-2 py-1 rounded-lg bg-white/10 text-[11px] font-mono text-white/80"
          >
            {speed}x
          </button>
          <button
            type="button"
            onClick={() => audioUrl && onSend(audioUrl, Math.max(1, seconds), recordedBlob || undefined)}
            aria-label="Send voice note"
            className="h-9 w-9 rounded-full bg-love-gradient text-white flex items-center justify-center shadow-glow-pink"
          >
            <Send className="h-4 w-4" />
          </button>
        </>
      )}
    </motion.div>
  );
}
