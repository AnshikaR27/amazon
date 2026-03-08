/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans:  ['DM Sans', 'sans-serif'],
        mono:  ['DM Mono', 'monospace'],
        serif: ['Fraunces', 'serif'],
      },
      colors: {
        ink:       '#1a1410',
        ink2:      '#4a3f32',
        ink3:      '#8a7a68',
        paper:     '#fdfaf5',
        paper2:    '#f5efe4',
        paper3:    '#ede4d5',
        border:    '#ddd3c0',
        border2:   '#c9bca8',
        accent:    '#b84000',
        amber:     '#c97a00',
        'green-dark': '#1a6235',
        'green-bg':   '#edf7f1',
        'green-bd':   '#9fd4b5',
        'red-dark':   '#a81c1c',
        'red-bg':     '#fdf0f0',
        'red-bd':     '#f0aaaa',
        'yellow-dark':'#7a5200',
        'yellow-bg':  '#fef6e4',
        'yellow-bd':  '#f0c870',
        'blue-dark':  '#1a4f90',
      },
      borderRadius: {
        card: '14px',
        pill: '100px',
      },
      boxShadow: {
        card:    '0 1px 8px rgba(80,50,20,0.09), 0 4px 24px rgba(80,50,20,0.06)',
        'card-lg': '0 8px 40px rgba(80,50,20,0.14)',
      },
    },
  },
  plugins: [],
}
