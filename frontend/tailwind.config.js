/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
      },
      colors: {
        bg: {
          DEFAULT: '#060913',
          soft: '#0b1020',
          card: '#101830',
        },
        neon: {
          blue: '#38bdf8',
          purple: '#a855f7',
          glow: '#22d3ee',
        },
      },
      boxShadow: {
        'neon-sm': '0 0 10px rgba(56,189,248,0.35)',
        'neon-md': '0 0 24px rgba(56,189,248,0.30), 0 0 60px rgba(168,85,247,0.15)',
        glass: '0 8px 32px rgba(0,0,0,0.45)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
        'float-slow': 'float 7s ease-in-out infinite',
      },
      keyframes: {
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-14px)' },
        },
      },
    },
  },
  plugins: [],
}
