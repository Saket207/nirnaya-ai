/** @type {import('tailwindcss').Config} */
// Warm retro palette (the original Nirnaya look). Token names are kept from the
// previous theme so every page picks up the new colours: night = page, plum = surfaces,
// bone = text, haze = muted text, lilac = terracotta accent, mint = good, coral = bad.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#312C29', // espresso: strong text, hard retro shadows
        night: '#FBF4EF', // linen page
        plum: { DEFAULT: '#FFFFFF', 2: '#FAF6F2', 3: '#DED1C9' }, // card, raised, lines
        lilac: { DEFAULT: '#D9684C', soft: '#FDEAE5', deep: '#B2553E' }, // terracotta
        mint: { DEFAULT: '#2E7D32', deep: '#1B5E20', soft: '#E8F5E9' },
        bone: '#312C29',
        stone: '#5D5753',
        haze: '#7A736E',
        amber: { DEFAULT: '#B26A00', soft: '#FFF3E0' },
        coral: { DEFAULT: '#C62828', soft: '#FFEBEE' },
        mustard: '#E0A34A',
        sand: '#F2EAE3',
      },
      fontFamily: {
        display: ['"DM Sans"', 'system-ui', 'sans-serif'],
        heading: ['"DM Sans"', 'system-ui', 'sans-serif'],
        sans: ['Geist', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        print: '3px 3px 0 0 #312C29',
        'print-sm': '2px 2px 0 0 #312C29',
        'print-lilac': '3px 3px 0 0 #D9684C',
        soft: '0 1px 2px rgba(49,44,41,.04), 0 4px 16px rgba(49,44,41,.05)',
      },
      keyframes: {
        rise: { '0%': { opacity: 0, transform: 'translateY(10px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
        grow: { '0%': { transform: 'scaleX(0)' }, '100%': { transform: 'scaleX(1)' } },
        fade: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
        twinkle: { '0%,86%,100%': { transform: 'scale(1) rotate(0deg)' }, '92%': { transform: 'scale(1.25) rotate(45deg)' } },
      },
      animation: {
        rise: 'rise .45s cubic-bezier(.2,.8,.2,1) both',
        float: 'float 4s ease-in-out infinite',
        grow: 'grow .8s cubic-bezier(.2,.8,.2,1) both',
        fade: 'fade .6s ease-out both',
        twinkle: 'twinkle 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
