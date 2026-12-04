import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"Segoe UI"', 'sans-serif'],
        serif: ['"Newsreader"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        ink: {
          950: '#06040b',
          900: '#0b0614',
          850: '#151021',
          800: '#1d162c',
          700: '#2a203e',
        },
        rose: {
          glow: '#e11d48',
          soft: '#fda4af',
        },
        violet: {
          glow: '#d9a45b',
          electric: '#f43f5e',
        },
        champagne: {
          DEFAULT: '#d9a45b',
          soft: '#f3dcb0',
        },
      },
      backgroundImage: {
        'love-gradient': 'linear-gradient(135deg, #e11d48 0%, #be123c 100%)',
        'love-gradient-soft': 'linear-gradient(135deg, rgba(225,29,72,0.14) 0%, rgba(217,164,91,0.12) 100%)',
        'midnight-radial': 'radial-gradient(ellipse 80% 55% at 15% 0%, rgba(225,29,72,0.10), transparent 55%), radial-gradient(ellipse 70% 55% at 85% 100%, rgba(217,164,91,0.08), transparent 55%)',
      },
      boxShadow: {
        'glow-pink': '0 10px 26px -10px rgba(225, 29, 72, 0.42)',
        'glow-violet': '0 10px 26px -10px rgba(217, 164, 91, 0.32)',
        'glass': '0 16px 40px -16px rgba(0, 0, 0, 0.65)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'shimmer': 'shimmer 2s linear infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
