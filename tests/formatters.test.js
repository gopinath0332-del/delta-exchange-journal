import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatAxisCurrency,
  formatCurrency,
  formatPnL,
  formatPrice,
  formatCompactCurrency,
  formatPosition,
  formatSignedCurrency,
  formatDrawdownPct,
  setDisplayCurrency,
  setUsdInrRate,
} from '../src/utils/formatters.js';

test('formatCurrency uses Indian digit grouping with the dollar symbol', () => {
  assert.equal(formatCurrency(999), '$999.00');
  assert.equal(formatCurrency(12345), '$12,345.00');
  assert.equal(formatCurrency(100000), '$1,00,000.00');
  assert.equal(formatCurrency(2398494), '$23,98,494.00');
  assert.equal(formatCurrency(12345678.9), '$1,23,45,678.90');
  assert.equal(formatCurrency(1234.5, '$', 4), '$1,234.5000');
});

test('formatCurrency puts the sign before the symbol and never shows -0', () => {
  assert.equal(formatCurrency(-52302), '-$52,302.00');
  assert.equal(formatCurrency(-0.00001), '$0.00');
  assert.equal(formatCurrency(NaN), '$0.00');
  assert.equal(formatCurrency(undefined), '$0.00');
});

test('formatPnL keeps the colour class alongside the grouped value', () => {
  assert.deepEqual(formatPnL(150000), { value: '$1,50,000.00', className: 'profit' });
  assert.deepEqual(formatPnL(-150000), { value: '-$1,50,000.00', className: 'loss' });
  assert.deepEqual(formatPnL(0), { value: '$0.00', className: 'neutral' });
});

test('formatSignedCurrency always shows a sign before the symbol', () => {
  assert.equal(formatSignedCurrency(1250), '+$1,250.00');
  assert.equal(formatSignedCurrency(-12345678.9), '-$1,23,45,678.90');
  assert.equal(formatSignedCurrency(0), '+$0.00');
  assert.equal(formatSignedCurrency(-0.001), '+$0.00');
});

test('formatAxisCurrency groups the Indian way with at most two decimals', () => {
  assert.equal(formatAxisCurrency(100000), '$1,00,000');
  assert.equal(formatAxisCurrency(-2500000), '-$25,00,000');
  assert.equal(formatAxisCurrency(12.5), '$12.5');
  assert.equal(formatAxisCurrency(0.123456), '$0.12');
  assert.equal(formatAxisCurrency(-0.001), '$0');
  assert.equal(formatAxisCurrency('n/a'), '');
});

test('formatDrawdownPct shows a fall, and a dash when the balance is unknown', () => {
  assert.equal(formatDrawdownPct(29.04), '-29.0%');
  assert.equal(formatDrawdownPct(0.01), '0.0%');
  assert.equal(formatDrawdownPct(null), '—');
});

test('formatPrice keeps 4 decimals only below 10', () => {
  assert.equal(formatPrice(96400), '96,400.00');
  assert.equal(formatPrice(123456.789), '1,23,456.79');
  assert.equal(formatPrice(0.31441), '0.3144');
  assert.equal(formatPrice(undefined), '—');
});

test('formatCompactCurrency shortens lakhs and crores and follows the display currency', () => {
  assert.equal(formatCompactCurrency(402.4), '+$402');
  assert.equal(formatCompactCurrency(-0.2), '+$0');
  setDisplayCurrency('INR');
  setUsdInrRate(85);
  try {
    assert.equal(formatCompactCurrency(-402), '-₹34K');
    assert.equal(formatCompactCurrency(1412), '+₹1.2L');
    assert.equal(formatCompactCurrency(150000), '+₹1.3Cr');
  } finally {
    setDisplayCurrency('USD');
  }
});

test('formatPosition reads the entry side', () => {
  assert.equal(formatPosition('buy'), 'Long');
  assert.equal(formatPosition('SELL'), 'Short');
  assert.equal(formatPosition(undefined), '—');
});

test('INR display converts dollar amounts at the set rate, leaves prices alone', () => {
  setDisplayCurrency('INR');
  setUsdInrRate(85);
  try {
    assert.equal(formatCurrency(1234.5), '₹1,04,932.50');
    assert.equal(formatCurrency(-52302, '$', 4), '-₹44,45,670.00');
    assert.equal(formatSignedCurrency(10), '+₹850.00');
    assert.equal(formatAxisCurrency(-100000), '-₹85,00,000');
    assert.equal(formatPrice(98765.4), '98,765.40');
    setUsdInrRate(-1);
    assert.equal(formatCurrency(1, '$', 2), '₹85.00');
  } finally {
    setDisplayCurrency('USD');
  }
  assert.equal(formatCurrency(1234.5, '$', 2), '$1,234.50');
});
