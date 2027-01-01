import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateAccountEquity,
  getTradeDate,
  istParts,
  fromISTInput,
  calculateMonthlyBreakdown,
  calculateDailyPnLMap,
  calculateWeeklyPnLMap,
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
  calculateDrawdown,
  calculateMaxDrawdown,
  calculatePnLBySymbol,
  getTradeFills,
  getReplayWindow,
  buildReplay,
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

test('groups weekly PnL from Monday to Sunday in IST, across a year end', () => {
  const closed = (exit_timestamp, pnl) => ({ status: 'CLOSED', exit_timestamp, pnl });
  const trades = [
    closed('2026-12-27T18:00:00Z', 1), // Sunday 23:30 IST
    closed('2026-12-27T19:00:00Z', 2), // Monday 00:30 IST
    closed('2027-01-03T12:00:00Z', 4), // Sunday of the same week
  ];
  assert.deepEqual(calculateWeeklyPnLMap(trades), { '2026-12-21': 1, '2026-12-28': 6 });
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

const closedOn = (day, pnl, symbol = 'A') => ({
  status: 'CLOSED', pnl, symbol, exit_timestamp: `2026-03-${day}T06:00:00Z`,
});

test('drawdown tracks the worst fall, its recovery and the current gap', () => {
  const dd = calculateDrawdown([
    closedOn('01', 100),
    closedOn('02', -60),
    closedOn('05', -20),
    closedOn('09', 90),
    closedOn('10', -30),
  ]);
  assert.equal(dd.maxDrawdown, 80);
  assert.equal(istParts(dd.peakDate).key, '2026-03-01');
  assert.equal(istParts(dd.troughDate).key, '2026-03-05');
  assert.equal(istParts(dd.recoveryDate).key, '2026-03-09');
  assert.equal(dd.longestDays, 8);
  assert.equal(dd.currentDrawdown, 30);
  assert.equal(dd.recoveryFactor, 1);
  assert.deepEqual(dd.series.map((p) => p.drawdown), [0, -60, -80, 0, -30]);
});

test('a loss from the start is a drawdown from zero that has not recovered', () => {
  const dd = calculateDrawdown([closedOn('01', -10), closedOn('04', -5)]);
  assert.equal(dd.maxDrawdown, 15);
  assert.equal(dd.currentDrawdown, 15);
  assert.equal(dd.recoveryDate, null);
  assert.equal(dd.longestDays, 3);
});

test('drawdown is empty without closed trades, and is kept per symbol', () => {
  const none = calculateDrawdown([]);
  assert.equal(none.maxDrawdown, 0);
  assert.equal(none.recoveryFactor, null);
  assert.equal(calculateMaxDrawdown([{ status: 'OPEN', pnl: -5 }]), 0);

  const rows = calculatePnLBySymbol([closedOn('01', -10, 'A'), closedOn('02', 50, 'B')]);
  assert.deepEqual(rows.map((r) => [r.symbol, r.maxDrawdown]), [['A', 10], ['B', 0]]);
});

const withBalances = (rows) => rows.map(([pnl, remaining_margin], i) => ({
  ...closedOn(String(i + 1).padStart(2, '0'), pnl), remaining_margin,
}));

test('drawdown percent compounds each trade return on the balance before it', () => {
  // 1000 -> 800 (-20%) -> 900 (+12.5%), then a deposit to 5000, which is not a gain
  const dd = calculateDrawdown(withBalances([[0, 1000], [-200, 800], [100, 900], [0, 5000]]));
  assert.equal(dd.maxDrawdownPct.toFixed(2), '20.00');
  assert.equal(istParts(dd.maxPctTroughDate).key, '2026-03-02');
  assert.equal(dd.currentDrawdownPct.toFixed(2), '10.00');
});

test('a run of low balance records does not inflate the whole fall', () => {
  // a +50 gain and the peak are recorded while the balance reads 600 too low
  const rows = [
    ...Array.from({ length: 5 }, () => [0, 1000]),
    [50, 450], ...Array.from({ length: 4 }, () => [0, 450]),
    ...Array.from({ length: 4 }, () => [0, 1050]),
    [-100, 950],
  ];
  const dd = calculateDrawdown(withBalances(rows));
  assert.equal(dd.maxDrawdown, 100);
  assert.equal(dd.maxDrawdownPct.toFixed(1), '9.5'); // 100 of 1050, not 100 of 450
});

test('drawdown percent is null without any recorded balance', () => {
  const dd = calculateDrawdown([closedOn('01', 10), closedOn('02', -5)]);
  assert.equal(dd.maxDrawdownPct, null);
  assert.equal(dd.currentDrawdownPct, null);
  assert.deepEqual(dd.series.map((p) => p.drawdownPct), [null, null]);
});


test('symbol and month fees are a cost whatever their stored sign', () => {
  const trade = (pnl, trading_fees) => ({
    symbol: 'BTCUSD', status: 'CLOSED', pnl, trading_fees, funding_charges: 0,
    exit_timestamp: '2026-05-10T10:00:00Z',
  });
  const trades = [trade(11, 1), trade(21, -1), trade(-9, 1)];
  const [btc] = calculatePnLBySymbol(trades);
  assert.equal(btc.fees, 3);
  assert.equal(btc.avgWin, 15);
  assert.equal(btc.avgLoss, -10);
  assert.equal(calculateMonthlyBreakdown(trades).reduce((sum, m) => sum + m.fees, 0), 3);
});

test('groups closed trades by strategy, with unnamed ones under Unknown', () => {
  const rows = calculatePnLBySymbol([
    { status: 'CLOSED', symbol: 'A', strategy_name: 'ema', pnl: 30 },
    { status: 'PARTIAL_CLOSED', symbol: 'B', strategy_name: 'ema', pnl: -10 },
    { status: 'CLOSED', symbol: 'A', pnl: 5 },
    { status: 'OPEN', symbol: 'A', strategy_name: 'rsi', pnl: 99 },
  ], 'strategy_name');
  assert.deepEqual(
    rows.map((r) => [r.strategy_name, r.tradeCount, r.pnl, r.winRate]),
    [['ema', 2, 20, 50], ['Unknown', 1, 5, 100]]
  );
});

const HOUR = 3600000;
const T0 = Date.UTC(2026, 0, 1);
const at = (hours) => new Date(T0 + hours * HOUR);
const hourly = (closes) => closes.map((close, i) => ({ time: T0 / 1000 + i * 3600, close, high: close + 1, low: close - 1 }));
const replay = (trade, closes, contractValue = 1, now = T0 + 1000 * HOUR) =>
  buildReplay(trade, hourly(closes), contractValue, HOUR, now);

test('replay follows a long through a partial exit and ends on the journal net PnL', () => {
  const trade = {
    status: 'CLOSED', entry_side: 'buy', entry_price: 100, order_size: 10, trading_fees: 2, funding_charges: -1,
    entry_timestamp: at(1.5), exit_timestamp: at(4.5),
    events: [
      { action: 'ENTRY_LONG', price: 100, order_size: 10, timestamp: at(1.5) },
      { action: 'EXIT_LONG_PARTIAL', price: 120, order_size: 5, pnl: 10, timestamp: { toDate: () => at(2.5) } },
      { action: 'EXIT_LONG', price: 130, order_size: 5, pnl: 15, timestamp: at(4.5).toISOString() },
    ],
  };
  const frames = replay(trade, [90, 110, 120, 140, 130, 500], 0.1);
  assert.deepEqual(frames.map((f) => f.pnl), [0, 10, 20, 30, 22, 22]);
  assert.deepEqual(frames.map((f) => f.state), ['before', 'open', 'open', 'open', 'closed', 'closed']);
  assert.deepEqual(getTradeFills(trade).map((f) => f.type), ['entry', 'partial', 'exit']);
});

test('replay gains on a short when price falls, and works without events', () => {
  const trade = {
    status: 'CLOSED', entry_side: 'sell', entry_price: 100, exit_price: 80, order_size: 2, pnl: 40,
    entry_timestamp: at(0.5), exit_timestamp: at(2.5),
  };
  assert.deepEqual(replay(trade, [90, 110, 80]).map((f) => f.pnl), [20, -20, 40]);
  // entry and exit inside one candle
  assert.equal(replay({ ...trade, exit_timestamp: at(0.7) }, [90]).at(-1).state, 'closed');
  // price history that stops before the exit still ends closed
  assert.equal(replay(trade, [90, 110]).at(-1).pnl, 40);
});

test('replay of a partly closed trade keeps the open remainder and runs to now', () => {
  const trade = {
    status: 'PARTIAL_CLOSED', entry_side: 'long', entry_price: 100, order_size: 4,
    entry_timestamp: at(0.5), exit_timestamp: at(1.5),
    events: [{ action: 'MILESTONE_EXIT', price: 110, order_size: 1 }],
  };
  const now = T0 + 2.5 * HOUR;
  const frames = replay(trade, [100, 110, 120], 1, now);
  assert.deepEqual(frames.map((f) => f.pnl), [0, 40, 70]);
  assert.equal(frames.at(-1).time, now);
  assert.equal(frames.at(-1).state, 'open');
  assert.equal(getReplayWindow(trade, now).end, now);
});

test('replay window picks a candle size from the time held', () => {
  const held = (hours) => getReplayWindow({
    status: 'CLOSED', entry_price: 1, entry_timestamp: at(0), exit_timestamp: at(hours),
  }, T0 + 1e6 * HOUR);
  assert.deepEqual([1, 10, 100, 24 * 365].map((h) => held(h).resolution), ['1m', '5m', '1h', '1d']);
  assert.equal(held(100).start, T0 - 10 * HOUR);
  assert.equal(held(100).end, T0 + 110 * HOUR);
});
