import { useState } from 'react';

/**
 * Converts a Unicode emoji string to its Twemoji hex codepoint filename.
 */
function emojiToCodePoint(emoji: string): string {
  const codePoints: string[] = [];
  for (const char of emoji) {
    const cp = char.codePointAt(0);
    if (cp !== undefined) {
      codePoints.push(cp.toString(16));
    }
  }
  // Twemoji omits FE0F variation selector unless ZWJ (200d) is present
  if (!codePoints.includes('200d')) {
    return codePoints.filter((cp) => cp !== 'fe0f').join('-');
  }
  return codePoints.join('-');
}

interface RealEmojiProps {
  emoji: string;
  size?: number;
  className?: string;
  label?: string;
}

/**
 * Renders a crisp, unified vector color emoji (Twemoji SVG) with automatic
 * native fallback when offline, replacing inconsistent OS glyph fonts.
 */
export default function RealEmoji({ emoji, size = 20, className = '', label }: RealEmojiProps) {
  const [failed, setFailed] = useState(false);
  const code = emojiToCodePoint(emoji);

  if (failed || !code) {
    return (
      <span
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={!label}
        className={`inline-flex items-center justify-center leading-none select-none ${className}`}
        style={{ fontSize: Math.round(size * 0.9) }}
      >
        {emoji}
      </span>
    );
  }

  return (
    <img
      src={`https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${code}.svg`}
      alt={label || emoji}
      width={size}
      height={size}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 select-none pointer-events-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
