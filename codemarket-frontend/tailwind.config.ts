import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        border: '#111111',
        ink: '#111111',
        muted: '#4b5563',
        surface: '#ffffff',
        canvas: '#fff7df',
        paper: '#fffdf4',
        acid: '#f5ff3d',
        punch: '#ff5ea8',
        cyber: '#31d7ff',
        grass: '#60f05f',
        grape: '#b69cff',
        brand: {
          50: '#eaf6ff',
          100: '#c9ebff',
          500: '#1fb6ff',
          600: '#008cff',
          700: '#005ec2',
        },
        mint: {
          50: '#ecfff0',
          500: '#60f05f',
          700: '#168a21',
        },
        amber: {
          50: '#fffbeb',
          500: '#ffcf24',
          700: '#9a6500',
        },
      },
      boxShadow: {
        brutal: '4px 4px 0 #111111',
        'brutal-lg': '8px 8px 0 #111111',
        'brutal-sm': '2px 2px 0 #111111',
        none: 'none',
      },
    },
  },
  plugins: [],
};

export default config;
