import { istDate, istParts } from './calculations.js';

// Chart.js draws on canvas, which can't read CSS variables, so resolve the
// design tokens from index.css at chart-build time.
export function chartTheme(root = document.documentElement) {
  const s = getComputedStyle(root);
  const v = (name) => s.getPropertyValue(name).trim();
  return {
    profit: v('--color-profit'),
    loss: v('--color-loss'),
    accent: v('--color-accent'),
    title: v('--color-text-primary'),
    muted: v('--color-text-muted'),
    grid: v('--color-border'),
    high: v('--color-high'),
    surface: v('--color-bg-secondary'),
  };
}

// Ticks for a time axis in ms: month starts over long ranges, whole days over short ones (IST)
export function dateTicks(min, max) {
  const DAY = 86400000;
  const { year, month, date } = istParts(min);
  const days = (max - min) / DAY;
  const step = Math.max(1, Math.ceil(days / 8));
  const at = days > 62 ? (i) => istDate(year, month + i) : (i) => istDate(year, month, date + i * step);
  const ticks = [];
  for (let i = 0; at(i) <= max; i += 1) {
    if (at(i) >= min) ticks.push({ value: at(i).getTime() });
  }
  return ticks;
}

// '#rrggbb' + alpha (0..1) -> '#rrggbbaa'. Tokens used in charts are 6-digit hex.
export function alpha(hex, a) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return hex + Math.round(a * 255).toString(16).padStart(2, '0');
}
