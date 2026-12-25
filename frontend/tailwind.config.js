/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0E0B16', // objects, hard shadows
        night: '#1A1230', // page
        plum: { DEFAULT: '#241A40', 2: '#2F2352', 3: '#3D2F68' }, // surfaces, raised, lines
        lilac: { DEFAULT: '#B9A5F5', soft: '#D9CEFB', deep: '#8F78E6' },
        mint: { DEFAULT: '#9FE3C9', deep: '#5FBF9C' },
        bone: '#F3EEE4', // text and 3D letters
        haze: '#A99FC8', // secondary text
        amber: '#F2B45C',
        coral: '#F0786A',
      },
      fontFamily: {
        display: ['Unbounded', 'system-ui', 'sans-serif'],
        sans: ['"Bricolage Grotesque Variable"', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        print: '4px 4px 0 0 #0E0B16',
        'print-sm': '2px 2px 0 0 #0E0B16',
        'print-lilac': '4px 4px 0 0 #8F78E6',
      },
      keyframes: {
        grid: { '0%': { transform: 'translateY(-50%)' }, '100%': { transform: 'translateY(0)' } },
        rise: { '0%': { opacity: 0, transform: 'translateY(14px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
        blink: { '0%,92%,100%': { transform: 'scaleY(1)' }, '95%': { transform: 'scaleY(0.1)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
      },
      animation: {
        grid: 'grid 18s linear infinite',
        rise: 'rise .5s cubic-bezier(.2,.8,.2,1) both',
        blink: 'blink 5s infinite',
        float: 'float 4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
