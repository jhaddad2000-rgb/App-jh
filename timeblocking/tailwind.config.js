module.exports = {
  content: ['./src/app.jsx'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', side: 'var(--side)', panel: 'var(--panel)', line: 'var(--line)', 'line-soft': 'var(--line-soft)',
        ink: 'var(--ink)', mute: 'var(--mute)', faint: 'var(--faint)', hover: 'var(--hover)',
        accent: 'var(--accent)', 'accent-soft': 'var(--accent-soft)',
        energy: 'var(--energy)', 'energy-soft': 'var(--energy-soft)', 'energy-ink': 'var(--energy-ink)',
        now: 'var(--now)', past: 'var(--past)', 'warn-soft': 'var(--warn-soft)', 'ok-soft': 'var(--ok-soft)',
      },
      boxShadow: { soft: 'var(--shadow)', lift: 'var(--lift)' },
      fontFamily: {
        sans: ['Geist', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
};
