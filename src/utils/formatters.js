// Formatting utilities for displaying data in a user-friendly way
import { DateTime } from 'luxon';
import { ref } from 'vue';
import { IST_ZONE } from './calculations.js';

const NUMBER_LOCALE = 'en-IN';
const storage = globalThis.localStorage;

// Display-only: stored values stay in USD. Templates that format money read these refs, so they re-render on toggle.
export const displayCurrency = ref(storage?.getItem('journal.displayCurrency') === 'INR' ? 'INR' : 'USD');
// shortcut: one user-set rate for all trades, not the rate on each trade's date; use historical rates if that matters
export const usdInrRate = ref(Number(storage?.getItem('journal.usdInrRate')) || 85);

export function setDisplayCurrency(code) {
  displayCurrency.value = code === 'INR' ? 'INR' : 'USD';
  storage?.setItem('journal.displayCurrency', displayCurrency.value);
}

export function setUsdInrRate(rate) {
  const number = Number(rate);
  if (!Number.isFinite(number) || number <= 0) return;
  usdInrRate.value = number;
  storage?.setItem('journal.usdInrRate', String(number));
}

/** Symbol of the active display currency: '$' or '₹'. */
export const currencySymbol = () => (displayCurrency.value === 'INR' ? '₹' : '$');

// Only '$' amounts convert; asset prices go through formatPrice and stay as quoted.
function toDisplay(value, currency, decimals) {
  if (currency !== '$' || displayCurrency.value !== 'INR') return { value, currency, decimals };
  return { value: value * usdInrRate.value, currency: '₹', decimals: Math.min(decimals, 2) };
}

/**
 * Group digits the Indian way (12,34,567.89) with a fixed number of decimals.
 * @param {number} value - Non-negative number
 * @param {number} decimals - Fraction digits to show
 * @returns {string} Grouped number, no sign or symbol
 */
export function groupIndian(value, decimals = 2) {
  return value.toLocaleString(NUMBER_LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Format currency value with proper decimals and sign.
 * Uses Indian digit grouping; the sign goes before the symbol (-$1,23,456.78).
 * @param {number} value - Currency value
 * @param {string} currency - Currency symbol (default: '$')
 * @param {number} decimals - Fraction digits (default: 2)
 * @returns {string} Formatted currency string
 */
export function formatCurrency(value, currency = '$', decimals = 2) {
  ({ value, currency, decimals } = toDisplay(value, currency, decimals));
  if (typeof value !== 'number' || isNaN(value)) return `${currency}${(0).toFixed(decimals)}`;

  const isNegative = value < 0 && Number(Math.abs(value).toFixed(decimals)) !== 0;
  return `${isNegative ? '-' : ''}${currency}${groupIndian(Math.abs(value), decimals)}`;
}

/**
 * Asset price as quoted, never converted: 4 decimals below 10, else 2.
 * @param {number} value - Price
 * @returns {string} e.g. "96,400.00", "0.3144" or "—"
 */
export function formatPrice(value) {
  if (typeof value !== 'number' || isNaN(value)) return '—';
  return formatCurrency(value, '', Math.abs(value) < 10 ? 4 : 2);
}

/**
 * Signed amount for tight spaces: no decimals, then K / L / Cr.
 * @param {number} value - Amount in USD
 * @returns {string} e.g. "+$402", "-₹34K", "+₹1.2L"
 */
export function formatCompactCurrency(value) {
  const { value: shown, currency } = toDisplay(Number(value) || 0, '$', 0);
  const size = Math.abs(shown);
  const [unit, suffix] = [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']].find(([limit]) => size >= limit) ?? [1, ''];
  const scaled = size / unit;
  const body = suffix ? `${+scaled.toFixed(scaled < 10 ? 1 : 0)}${suffix}` : size.toFixed(0);
  return `${shown < 0 && body !== '0' ? '-' : '+'}${currency}${body}`;
}

/**
 * Format currency with an explicit + or - sign (+$1,250.00 / -$52,302.00).
 * @param {number} value - Currency value
 * @param {number} decimals - Fraction digits (default: 2)
 * @param {string} currency - Currency symbol (default: '$')
 * @returns {string} Signed currency string
 */
export function formatSignedCurrency(value, decimals = 2, currency = '$') {
  let number = typeof value === 'number' && !isNaN(value) ? value : 0;
  ({ value: number, currency, decimals } = toDisplay(number, currency, decimals));
  const sign = number < 0 && Number(Math.abs(number).toFixed(decimals)) !== 0 ? '-' : '+';
  return `${sign}${currency}${groupIndian(Math.abs(number), decimals)}`;
}

/**
 * Compact currency for chart axis ticks: Indian grouping, at most 2 decimals.
 * @param {number} value - Tick value
 * @param {string} currency - Currency symbol (default: '$')
 * @returns {string} e.g. "-$1,00,000" or "$12.5"
 */
export function formatAxisCurrency(value, currency = '$') {
  let number = Number(value);
  if (!Number.isFinite(number)) return '';
  ({ value: number, currency } = toDisplay(number, currency, 2));
  const body = Math.abs(number).toLocaleString(NUMBER_LOCALE, { maximumFractionDigits: 2 });
  return `${number < 0 && body !== '0' ? '-' : ''}${currency}${body}`;
}

/**
 * Format currency with color class based on positive/negative
 * @param {number} value - Currency value
 * @param {string} currency - Currency symbol (default: '$')
 * @returns {Object} {value: formatted string, className: CSS class}
 */
export function formatPnL(value, currency = '$') {
  const formatted = formatCurrency(value, currency);
  let className = 'neutral';

  if (value > 0) {
    className = 'profit';
  } else if (value < 0) {
    className = 'loss';
  }

  return {
    value: formatted,
    className,
  };
}

/**
 * Format percentage value
 * @param {number} value - Percentage value (0-100)
 * @param {number} decimals - Number of decimal places (default: 2)
 * @returns {string} Formatted percentage string
 */
export function formatPercentage(value, decimals = 2) {
  if (typeof value !== 'number' || isNaN(value)) return '0.00%';
  return `${value.toFixed(decimals)}%`;
}

/**
 * A drawdown percentage, shown as a fall. Null means no account balance is recorded.
 * @param {number|null} value - Size of the fall, 0 or more
 * @returns {string} e.g. "-29.0%", "0.0%" or "—"
 */
export function formatDrawdownPct(value) {
  if (value === null || value === undefined) return '—';
  return `${Number(value.toFixed(1)) === 0 ? '' : '-'}${value.toFixed(1)}%`;
}

/**
 * Format date/timestamp for display
 * @param {any} timestamp - Firestore timestamp or Date object
 * @param {string} format - Date format (default: 'LLL dd, yyyy HH:mm')
 * @returns {string} Formatted date string
 */
export function formatDate(timestamp, format = 'LLL dd, yyyy HH:mm') {
  if (!timestamp) return 'N/A';

  let date;
  // Handle Firestore Timestamp
  if (timestamp.toDate && typeof timestamp.toDate === 'function') {
    date = timestamp.toDate();
  } else if (timestamp instanceof Date) {
    date = timestamp;
  } else if (typeof timestamp === 'string' || typeof timestamp === 'number') {
    date = new Date(timestamp);
  } else {
    return 'Invalid Date';
  }

  try {
    return DateTime.fromJSDate(date, { zone: IST_ZONE }).toFormat(format);
  } catch (error) {
    console.error('Date formatting error:', error);
    return 'Invalid Date';
  }
}

/**
 * Format date for display in short format
 * @param {any} timestamp - Firestore timestamp or Date object
 * @returns {string} Formatted short date string
 */
export function formatShortDate(timestamp) {
  return formatDate(timestamp, 'LLL dd, yyyy');
}

/**
 * Format time only
 * @param {any} timestamp - Firestore timestamp or Date object
 * @returns {string} Formatted time string
 */
export function formatTime(timestamp) {
  return formatDate(timestamp, 'HH:mm:ss');
}

/**
 * Format trade status with appropriate styling
 * @param {string} status - Trade status ('OPEN' or 'CLOSED')
 * @returns {Object} {text: status, className: CSS class}
 */
export function formatTradeStatus(status) {
  const statusUpper = (status || 'UNKNOWN').toUpperCase();

  return {
    text: statusUpper,
    className: statusUpper === 'OPEN' ? 'status-open' : 'status-closed',
  };
}

/**
 * Format trade side (entry/exit action) with color
 * @param {string} side - 'buy' or 'sell'
 * @returns {Object} {text: formatted side, className: CSS class}
 */
export function formatTradeSide(side) {
  const sideUpper = (side || '').toUpperCase();

  return {
    text: sideUpper,
    className: sideUpper === 'BUY' ? 'side-buy' : 'side-sell',
  };
}

/** 'Long' or 'Short' from the side a trade was entered on. */
export function formatPosition(entrySide) {
  const side = String(entrySide || '').toLowerCase();
  if (side === 'buy' || side === 'long') return 'Long';
  return side === 'sell' || side === 'short' ? 'Short' : '—';
}

/** CSS class for an amount: profit, loss, or none when it is zero or missing. */
export const pnlClass = (value) => (value > 0 ? 'profit' : value < 0 ? 'loss' : '');

/**
 * Format large numbers with K/M suffix
 * @param {number} value - Number to format
 * @returns {string} Formatted number string
 */
export function formatLargeNumber(value) {
  if (typeof value !== 'number' || isNaN(value)) return '0.00';

  const absValue = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (absValue >= 1000000) {
    return `${sign}${(absValue / 1000000).toFixed(2)}M`;
  } else if (absValue >= 1000) {
    return `${sign}${(absValue / 1000).toFixed(2)}K`;
  } else {
    return `${sign}${absValue.toFixed(2)}`;
  }
}

/**
 * Calculate and format days held
 * @param {any} entryTimestamp - Entry timestamp
 * @param {any} exitTimestamp - Exit timestamp (null if trade is open)
 * @returns {string} Days held string
 */
export function formatDaysHeld(entryTimestamp, exitTimestamp) {
  if (!entryTimestamp) return 'N/A';

  const entryDate =
    entryTimestamp.toDate?.() || new Date(entryTimestamp);
  const exitDate = exitTimestamp
    ? exitTimestamp.toDate?.() || new Date(exitTimestamp)
    : new Date();

  const diffMs = exitDate - entryDate;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

  if (diffDays > 0) {
    return `${diffDays}d ${diffHours}h`;
  } else {
    return `${diffHours}h`;
  }
}

/**
 * Format a ratio value (like Profit Factor or Risk/Reward)
 * @param {number} value - Ratio value
 * @returns {string} Formatted ratio string (e.g., "1.50", "∞", or "—")
 */
export function formatRatio(value) {
  if (value === null || value === undefined || isNaN(value)) return '—';
  if (value === Infinity) return '∞';
  return value.toFixed(2);
}

