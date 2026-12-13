// Chart.js draws on canvas, which can't read CSS variables, so resolve the
// design tokens from index.css at chart-build time.
export function chartTheme(root = document.documentElement) {
  const s = getComputedStyle(root);
  const v = (name) => s.getPropertyValue(name).trim();
  return {
    profit: v('--color-profit'),
    loss: v('--color-loss'),
    primary: v('--color-primary'),
    warning: v('--color-warning'),
    title: v('--color-text-primary'),
    text: v('--color-text-secondary'),
    muted: v('--color-text-tertiary'),
    grid: v('--color-border'),
    border: v('--color-border-strong'),
    surface: v('--color-bg-secondary'),
    bg: v('--color-bg-primary'),
  };
}

// '#rrggbb' + alpha (0..1) -> '#rrggbbaa'. Tokens used in charts are 6-digit hex.
export function alpha(hex, a) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return hex + Math.round(a * 255).toString(16).padStart(2, '0');
}
