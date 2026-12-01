/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        frost: {
          950: '#070d19',
          900: '#0c1526',
          800: '#132138',
          700: '#1d3254',
        },
      },
    },
  },
  plugins: [],
};
