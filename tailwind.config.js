/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{ts,tsx,html}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Palette: White #FFFFFF, Blue Violet #884DD1, Pacific Cyan #068D9D,
      // Platinum #E7EEEF, Black #000000, Cinnabar #FF3333.
      colors: {
        // Primary: Blue Violet
        brand: {
          50: '#f5effc',
          100: '#ebdff8',
          200: '#d9c3f1',
          300: '#c2a1e8',
          400: '#a978dc',
          500: '#9156d6',
          600: '#884dd1',
          700: '#6f3bb0',
          800: '#582f8c',
          900: '#43256b',
          950: '#2a1745',
        },
        // Secondary / highlight: Pacific Cyan
        accent: {
          50: '#e6f6f8',
          100: '#c8ecf0',
          200: '#9edce3',
          300: '#6bc7d1',
          400: '#34b0be',
          500: '#068d9d',
          600: '#057886',
          700: '#046370',
          800: '#054f59',
          900: '#063e46',
          950: '#032a30',
        },
        // Surfaces and text: Platinum to Black
        ink: {
          50: '#f4f7f8',
          100: '#e7eeef',
          200: '#d3dee0',
          300: '#b5c4c7',
          400: '#8a9c9f',
          500: '#637578',
          600: '#475659',
          700: '#323e40',
          800: '#1f2829',
          900: '#0f1415',
          950: '#000000',
        },
        // Destructive only: Cinnabar
        danger: {
          50: '#fff1f1',
          100: '#ffdfdf',
          200: '#ffc2c2',
          300: '#ff9494',
          400: '#ff6b6b',
          500: '#ff3333',
          600: '#d61f1f',
          700: '#b01414',
          800: '#8c1212',
          900: '#721414',
          950: '#3f0606',
        },
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Inter',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
      keyframes: {
        'keep-notes-in': {
          '0%': { opacity: '0', transform: 'translateY(6px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      animation: {
        'keep-notes-in': 'keep-notes-in 160ms ease-out',
      },
    },
  },
  plugins: [],
}
