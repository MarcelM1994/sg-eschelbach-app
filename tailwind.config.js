/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Vereinsfarben – bei Bedarf hier und in src/config.ts anpassen
        // Rot-Weiß der SG 2000 Eschelbach
        club: {
          50: '#fdf2f3',
          100: '#fbe0e4',
          500: '#e0233f',
          600: '#c8102e',
          700: '#a00d25',
          900: '#5c0714',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
