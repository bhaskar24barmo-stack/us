import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"Segoe UI"', 'Roboto', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
      },
      colors: {
        ink: {
          950: '#07050b',
          900: '#0d0914',
          850: '#140f1e',
          800: '#1c1529',
          700: '#281e3b',
        },
        rose: {
          glow: '#f43f5e',
          soft: '#fda4af',
        },
        violet: {
          glow: '#8b5cf6',
          electric: '#a855f7',
        },
        champagne: {
          DEFAULT: '#e5c17d',
          soft: '#f3dcb0',
        },
      },
      backgroundImage: {
        'love-gradient': 'linear-gradient(135deg, #e11d48 0%, #9333ea 100%)',
        'love-gradient-soft': 'linear-gradient(135deg, rgba(225,29,72,0.16) 0%, rgba(147,51,234,0.16) 100%)',
        'midnight-radial': 'radial-gradient(ellipse 80% 60% at 15% 0%, rgba(225,29,72,0.12), transparent 55%), radial-gradient(ellipse 70% 60% at 85% 100%, rgba(124,58,237,0.12), transparent 55%)',
      },
      boxShadow: {
        'glow-pink': '0 10px 28px -8px rgba(225, 29, 72, 0.45)',
        'glow-violet': '0 10px 28px -8px rgba(139, 92, 246, 0.45)',
        'glass': '0 16px 44px -14px rgba(0, 0, 0, 0.72)',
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
