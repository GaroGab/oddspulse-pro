/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        slate: {
          50: 'rgb(var(--ui-50) / <alpha-value>)',
          100: 'rgb(var(--ui-100) / <alpha-value>)',
          200: 'rgb(var(--ui-200) / <alpha-value>)',
          300: 'rgb(var(--ui-300) / <alpha-value>)',
          400: 'rgb(var(--ui-400) / <alpha-value>)',
          500: 'rgb(var(--ui-500) / <alpha-value>)',
          600: 'rgb(var(--ui-600) / <alpha-value>)',
          700: 'rgb(var(--ui-700) / <alpha-value>)',
          800: 'rgb(var(--ui-800) / <alpha-value>)',
          900: 'rgb(var(--ui-900) / <alpha-value>)',
          950: 'rgb(var(--ui-950) / <alpha-value>)',
        },
        obsidian: {
          950: '#04060d',
          900: '#070b16',
          850: '#0c1222',
          800: '#111a2e',
          700: '#1a2744',
        },
        brand: {
          100: 'rgb(var(--brand-100) / <alpha-value>)',
          200: 'rgb(var(--brand-200) / <alpha-value>)',
          300: 'rgb(var(--brand-300) / <alpha-value>)',
          400: 'rgb(var(--brand-400) / <alpha-value>)',
          500: 'rgb(var(--brand-500) / <alpha-value>)',
          600: 'rgb(var(--brand-600) / <alpha-value>)',
        },
        accent: {
          100: 'rgb(var(--accent-100) / <alpha-value>)',
          200: 'rgb(var(--accent-200) / <alpha-value>)',
          300: 'rgb(var(--accent-300) / <alpha-value>)',
          400: 'rgb(var(--accent-400) / <alpha-value>)',
          500: 'rgb(var(--accent-500) / <alpha-value>)',
          600: 'rgb(var(--accent-600) / <alpha-value>)',
        },
      },
      boxShadow: {
        glow: '0 0 28px -6px rgb(var(--brand-400) / 0.42)',
        'glow-emerald': '0 0 28px -6px rgba(16, 185, 129, 0.45)',
        'glow-accent': '0 0 28px -6px rgb(var(--accent-500) / 0.44)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      },
      keyframes: {
        'pulse-slow': {
          '0%, 100%': { opacity: '0.35', transform: 'scale(1)' },
          '50%': { opacity: '0.62', transform: 'scale(1.06)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'flash-up': {
          '0%': { backgroundColor: 'rgba(16, 185, 129, 0.38)', boxShadow: '0 0 18px rgba(16, 185, 129, 0.5)' },
          '100%': { backgroundColor: 'transparent', boxShadow: 'none' },
        },
        'flash-down': {
          '0%': { backgroundColor: 'rgba(244, 63, 94, 0.38)', boxShadow: '0 0 18px rgba(244, 63, 94, 0.5)' },
          '100%': { backgroundColor: 'transparent', boxShadow: 'none' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(0, -6px, 0) scale(1.02)' },
        },
        'radar-spin': {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        'pop-check': {
          '0%': { transform: 'scale(0.6)', opacity: '0' },
          '60%': { transform: 'scale(1.18)', opacity: '1' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        'pulse-slow': 'pulse-slow 9s ease-in-out infinite',
        shimmer: 'shimmer 2.4s linear infinite',
        'flash-up': 'flash-up 1.5s ease-out',
        'flash-down': 'flash-down 1.5s ease-out',
        'float-slow': 'float-slow 5s ease-in-out infinite',
        'radar-spin': 'radar-spin 3.2s linear infinite',
        'pop-check': 'pop-check 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
    },
  },
  plugins: [],
};
