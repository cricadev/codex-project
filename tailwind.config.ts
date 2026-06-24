import type { Config } from 'tailwindcss'

export default {
  darkMode: 'class',
  content: [],
  theme: {
    extend: {
      fontFamily: {
        display: ['Orbitron', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        neon: '0 0 32px rgba(34, 211, 238, 0.28)',
        magenta: '0 0 32px rgba(217, 70, 239, 0.22)'
      },
      keyframes: {
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' }
        },
        pulseRing: {
          '0%, 100%': { opacity: '0.28', transform: 'scale(0.98)' },
          '50%': { opacity: '0.6', transform: 'scale(1.03)' }
        }
      },
      animation: {
        scan: 'scan 5s linear infinite',
        pulseRing: 'pulseRing 2.8s ease-in-out infinite'
      }
    }
  },
  plugins: []
} satisfies Config
