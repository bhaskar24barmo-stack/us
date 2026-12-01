import { Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';

const BAR_HEIGHTS = [38, 62, 48, 82, 55, 92, 68, 42, 76, 88, 52, 64, 90, 58, 72, 44, 80, 60, 50, 74];

export default function VoiceMessagePlayer({ url, durationSec = 4 }: { url: string; durationSec?: number }) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [progress, setProgress] = useState(0);
  const [totalSec, setTotalSec] = useState(durationSec);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function toggle() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.playbackRate = speed;
      void el.play();
      setPlaying(true);
    }
  }

  function nextSpeed() {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  function seekToRatio(ratio: number) {
    const el = audioRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    el.currentTime = Math.max(0, Math.min(1, ratio)) * el.duration;
    setProgress(ratio);
  }

  const fmt = (s: number) => {
    const rounded = Math.max(0, Math.floor(s));
    return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
  };

  const activeBars = Math.round(progress * BAR_HEIGHTS.length);
  const shownSec = playing && totalSec > 0 ? Math.max(0, totalSec * (1 - progress)) : totalSec;

  return (
    <div className="flex items-center gap-2.5 min-w-[220px]">
      <audio
        ref={audioRef}
        src={url}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setTotalSec(d);
        }}
        onTimeUpdate={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setProgress(e.currentTarget.currentTime / d);
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        className="hidden"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center shrink-0 hover:bg-white/25 transition-colors"
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
      </button>
      <div className="flex-1 flex items-center gap-[3px] h-6" role="slider" aria-label="Voice progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        {BAR_HEIGHTS.map((h, i) => {
          const filled = i < activeBars;
          return (
            <button
              key={i}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                seekToRatio((i + 1) / BAR_HEIGHTS.length);
              }}
              aria-label={`Seek to ${Math.round(((i + 1) / BAR_HEIGHTS.length) * 100)}%`}
              style={{ height: `${h}%` }}
              className={`flex-1 min-w-[3px] rounded-full transition-colors ${
                filled ? 'bg-white' : 'bg-white/40 hover:bg-white/65'
              }`}
            />
          );
        })}
      </div>
      <span className="text-[11px] font-mono tabular-nums text-white/85">{fmt(shownSec)}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          nextSpeed();
        }}
        className="px-1.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[10px] font-mono tabular-nums transition-colors"
      >
        {speed}x
      </button>
    </div>
  );
}
