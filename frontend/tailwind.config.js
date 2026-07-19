/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['"Space Grotesk"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        base: 'var(--bg-base)',
        elevated: 'var(--bg-elevated)',
        primary: {
          400: 'var(--primary-400)',
          500: 'var(--primary-500)',
          600: 'var(--primary-600)',
        },
        accent: {
          warm: 'var(--accent-warm)',
        },
        success: 'var(--success)',
        danger: 'var(--danger)',
        brand: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0d9488',
          900: '#134e4a',
        },
        darkbg: 'var(--bg-base)',
        cardbg: 'var(--bg-elevated)',
      },
      textColor: {
        primary: 'var(--text-primary)',
        muted: 'var(--text-muted)',
      },
      borderColor: {
        subtle: 'var(--border-subtle)',
        glass: 'var(--glass-border)',
      },
      backgroundColor: {
        glass: 'var(--glass-bg)',
      },
      borderRadius: {
        'sm': 'var(--radius-sm)',
        'md': 'var(--radius-md)',
        'full': 'var(--radius-full)',
      },
      boxShadow: {
        'soft': '0 8px 30px rgba(0,0,0,0.4)',
      },
    },
  },
  plugins: [],
}
