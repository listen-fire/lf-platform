import type { Config } from 'tailwindcss';
import typography from '@tailwindcss/typography';
import containerQueries from '@tailwindcss/container-queries';

// The brand enters here: the ramps below are redefined, so every existing
// `gray-*` and `primary-*` class follows without a per-file edit. Gray steps are
// named by role (100 soft border, 400 faint text, 500 dim text, 900 ink).
const config: Config = {
  content: [
    './src/**/*.{ts,tsx}',
    // The story renderer lives in its own package (two mounts: this app's
    // workbench panel and the standalone HTML page), so its classes have to be
    // scanned from here too — Tailwind only emits what it can SEE.
    '../../packages/story-view/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Inter Variable"',
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        display: ['"Overpass Variable"', 'Overpass', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        gray: {
          50: '#f6f7f9',
          100: '#e4e7ee',
          200: '#d3d8e2',
          300: '#b4bbca',
          400: '#8b92a5',
          500: '#5b6275',
          600: '#454b5c',
          700: '#2f3442',
          800: '#1b1f29',
          900: '#0b0d12',
          950: '#06080c',
        },
        primary: {
          DEFAULT: '#4d7c0f',
          50: '#eef3dc',
          100: '#e0e9c4',
          200: '#cad9a4',
          300: '#b6c981',
          400: '#a1b65b',
          500: '#7d9a35',
          600: '#4d7c0f',
          700: '#3f6410',
          800: '#2f4c0e',
          900: '#1f330a',
        },
        ink: '#0b0d12',
        panel: '#f6f7f9',
        line: { DEFAULT: '#e4e7ee', strong: '#d3d8e2' },
        dim: '#5b6275',
        faint: '#8b92a5',
        accent: { DEFAULT: '#a1b65b', ink: '#4d7c0f', wash: '#eef3dc' },
        ok: { DEFAULT: '#0f766e', wash: '#e6f6f3' },
        bad: { DEFAULT: '#dc2626', wash: '#fff5f5', line: '#f5c2c2' },
        live: { DEFAULT: '#2563eb', wash: '#eef3ff' },
      },
    },
  },
  plugins: [typography, containerQueries],
};

export default config;
