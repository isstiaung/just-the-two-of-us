// The colours the app is drawn in are CSS variables (set in
// src/app/globals.css), so the whole app follows the device between light and
// dark without a single component knowing. `<alpha-value>` keeps Tailwind's
// opacity suffixes working (bg-warm-500/15).
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const shades = (name, steps) => Object.fromEntries(steps.map((s) => [s, v(`${name}-${s}`)]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}', './extensions/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // "white" is the surface cards and boxes sit on; "gray" is ink, from
        // faint (100) to strong (900). In the dark both turn over.
        white: v('white'),
        gray: shades('gray', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
        cream: shades('cream', [50, 100, 200]),
        warm: shades('warm', [500, 600, 700]),
      },
      // Words written in white sit on a colour (a button, a photo), and stay
      // white whatever the surface does.
      textColor: {
        white: 'rgb(255 255 255 / <alpha-value>)',
      },
      fontFamily: {
        serif: ['Crimson Text', 'Georgia', 'serif'],
        sans: ['DM Sans', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
