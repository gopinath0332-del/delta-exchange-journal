import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateAccountEquity,
  getTradeDate,
  istParts,
  fromISTInput,
  calculateMonthlyBreakdown,
  calculateDailyPnLMap,
  calculateTimeBasedPerformance,
  calculateEndingAccountEquity,
  getTradeGrossPnL,
  getTradeNetPnL,
  getTradeRealizedPnL,
  getTradeUnrealizedPnL,
  validateTradeQuantityConsistency,
  getTradeYears,
  calculateExpectancy,
  calculateSideStats,
  calculateDailyFeesMap,
  percentile,
  buildHistogram,
} from '../src/utils/calculations.js';

test('uses event exit PnL for gross PnL on partial and multiple exits', () => {
  const trade = {
    pnl: 999,
    status: 'PARTIAL_CLOSED',
    events: [
      { action: 'ENTRY_LONG', pnl: 100, order_size: 10 },
      { action: 'PARTIAL_EXIT', pnl: 40, order_size: 4 },
      { action: 'MILESTONE_EXIT', pnl: 25, order_size: 3 },
    ],
  };

  assert.equal(getTradeGrossPnL(trade), 65);
});

test('uses positive fees as costs and signed funding as net cash flow', () => {
  const trade = {
    status: 'CLOSED',
    pnl: 100,
    trading_fees: 12,
    funding_charges: -5,
  };
  assert.equal(getTradeNetPnL(trade), 83);

  const fundingProfit = { ...trade, funding_charges: 8 };
  assert.equal(getTradeNetPnL(fundingProfit), 96);

  const legacyNegativeFee = { ...trade, trading_fees: -12 };
  assert.equal(getTradeNetPnL(legacyNegativeFee), 83);
});

test('calculates unrealized PnL for open long and short trades', () => {
  const longTrade = {
    status: 'OPEN',
    entry_side: 'buy',
    entry_price: 100,
    mark_price: 110,
    order_size: 2,
  };
  const shortTrade = {
    status: 'OPEN',
    entry_side: 'sell',
    entry_price: 100,
    current_price: 90,
    order_size: 3,
  };

  assert.equal(getTradeUnrealizedPnL(longTrade), 20);
  assert.equal(getTradeUnrealizedPnL(shortTrade), 30);
  assert.equal(getTradeRealizedPnL(longTrade), 0);
});

test('validates trade and exit event quantities', () => {
  const mismatch = {
    order_size: 10,
    events: [
      { action: 'PARTIAL_EXIT', order_size: 4 },
      { action: 'PARTIAL_EXIT', order_size: 3 },
    ],
  };
  const result = validateTradeQuantityConsistency(mismatch);

  assert.equal(result.valid, false);
  assert.equal(result.exitSize, 7);
  assert.equal(result.difference, 3);
  assert.equal(result.warnings.length, 1);

  const match = {
    order_size: 10,
    events: [
      { action: 'PARTIAL_EXIT', order_size: 4 },
      { action: 'PARTIAL_EXIT', order_size: 6 },
    ],
  };
  assert.equal(validateTradeQuantityConsistency(match).valid, true);
});

test('calculates account equity using starting balance and realized PnL', () => {
  const trades = [
    {
      status: 'CLOSED',
      pnl: 100,
      trading_fees: 10,
      funding_charges: 0,
      account_starting_equity: 1000,
      entry_timestamp: new Date('2026-01-01T00:00:00Z'),
    },
    {
      status: 'CLOSED',
      pnl: -50,
      trading_fees: 5,
      funding_charges: -2,
      entry_timestamp: new Date('2026-01-02T00:00:00Z'),
    },
  ];

  const curve = calculateAccountEquity(trades);
  assert.deepEqual(curve.map(point => point.equity), [1090, 1033]);
  assert.equal(calculateEndingAccountEquity(trades), 1033);
});

test('dates a trade by when it was closed, falling back to when it was opened', () => {
  const entry = new Date('2026-11-28T06:00:00Z');
  const exit = new Date('2026-12-02T06:00:00Z');
  assert.equal(istParts(getTradeDate({ entry_timestamp: entry, exit_timestamp: exit })).month, 11);
  assert.equal(istParts(getTradeDate({ entry_timestamp: entry })).month, 10);
  assert.equal(istParts(getTradeDate({ entry_timestamp: entry, exit_timestamp: 'bad' })).month, 10);
  assert.equal(getTradeDate({}), null);
});

test('buckets by the IST day, month and hour on any device timezone', () => {
  // 30 Nov 19:00 UTC is 1 Dec 00:30 IST, a Tuesday
  const trades = [{ status: 'CLOSED', pnl: 5, entry_timestamp: new Date('2026-11-30T19:00:00Z') }];
  assert.equal(calculateMonthlyBreakdown(trades)[11].pnl, 5);
  assert.deepEqual(calculateDailyPnLMap(trades), { '2026-12-01': 5 });
  const { byDay, byHour } = calculateTimeBasedPerformance(trades);
  assert.equal(byDay.find((d) => d.name === 'Tuesday').total, 1);
  assert.equal(byHour[0].total, 1);
});

test('round-trips a datetime-local value as IST', () => {
  const date = fromISTInput('2026-12-01T00:30');
  assert.equal(date.toISOString(), '2026-11-30T19:00:00.000Z');
  assert.equal(istParts(date).input, '2026-12-01T00:30');
  assert.equal(istParts('not a date'), null);
});

test('lists years with trades, newest first, else the current IST year', () => {
  const trades = [
    { exit_timestamp: '2025-03-01T00:00:00Z' },
    { exit_timestamp: '2026-03-01T00:00:00Z' },
  ];
  assert.deepEqual(getTradeYears(trades), [2026, 2025]);
  assert.deepEqual(getTradeYears([]), [istParts(new Date()).year]);
});

test('expectancy and long/short stats count only closed trades', () => {
  const trades = [
    { status: 'CLOSED', entry_side: 'buy', pnl: 30 },
    { status: 'CLOSED', entry_side: 'BUY', pnl: -10 },
    { status: 'CLOSED', entry_side: 'sell', pnl: -5 },
    { status: 'OPEN', entry_side: 'sell', pnl: 500 },
  ];
  assert.equal(calculateExpectancy(trades), 5);
  assert.equal(calculateExpectancy([]), 0);

  const [long, short] = calculateSideStats(trades);
  assert.deepEqual(long, { side: 'Long', count: 2, winRate: 50, pnl: 20, expectancy: 10, profitFactor: 3 });
  assert.equal(short.count, 1);
  assert.equal(short.pnl, -5);
});

test('daily fees count as a cost whatever their stored sign', () => {
  const day = { exit_timestamp: '2026-03-01T06:00:00Z' };
  assert.deepEqual(
    calculateDailyFeesMap([{ ...day, trading_fees: 2 }, { ...day, trading_fees: -3 }]),
    { '2026-03-01': 5 }
  );
});

test('percentile interpolates and ignores input order', () => {
  assert.equal(percentile([5, 1, 3], 50), 3);
  assert.equal(percentile([0, 10], 25), 2.5);
  assert.equal(percentile([], 99), 0);
});

test('histogram counts outliers in the end bins instead of stretching the axis', () => {
  const values = [...Array.from({ length: 200 }, (_, i) => (i % 100) - 50), 2400];
  const { bins, max, above } = buildHistogram(values);
  assert.ok(max <= 100);
  assert.equal(above, 1);
  assert.equal(bins.reduce((sum, b) => sum + b.count, 0), values.length);
  assert.ok(bins.some((b) => b.start === 0 || b.end === 0));
  assert.deepEqual(buildHistogram([]).bins, []);
});
