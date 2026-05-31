import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-plus-jakarta)', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        border: 'var(--border)',
        ink: 'var(--foreground)',
        muted: 'var(--muted-foreground)',
        surface: 'var(--card)',
        canvas: 'var(--background)',
        paper: 'var(--muted)',
        acid: 'var(--primary)',
        punch: 'var(--danger)',
        cyber: 'var(--info)',
        grass: 'var(--success)',
        grape: 'var(--muted)',
        brand: {
          50: '#f2f7ff',
          100: '#dbeafe',
          500: '#4f8cff',
          600: '#2563eb',
          700: '#1d4ed8',
        },
        mint: {
          50: '#effaf1',
          500: '#74c987',
          700: '#24743a',
        },
        amber: {
          50: '#fff8df',
          500: '#ffd45a',
          700: '#7a5200',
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
