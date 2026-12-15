/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Instrument Serif"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        bg: {
          DEFAULT: '#0C0D10',
          soft: '#13141A',
          card: '#1A1C24',
          elevated: '#20222C',
        },
        neon: {
          blue: '#D4A373',      // warm gold (Obsidian accent)
          purple: '#A78BFA',    // soft violet
          glow: '#52B788',      // jade
        },
        text: {
          primary: '#F4F1EA',
          secondary: '#A9A49B',
          muted: '#726E67',
        },
      },
      boxShadow: {
        'neon-sm': '0 0 12px rgba(212, 163, 115, 0.25)',
        'neon-md': '0 0 28px rgba(212, 163, 115, 0.22), 0 0 60px rgba(167, 139, 250, 0.12)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.45)',
        soft: '0 4px 24px rgba(0, 0, 0, 0.35)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.25rem',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'float-slow': 'float 8s ease-in-out infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-12px)' },
        },
      },
    },
  },
  plugins: [],
}
