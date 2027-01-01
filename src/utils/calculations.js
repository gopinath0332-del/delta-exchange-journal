// Utility functions for calculating trading statistics and metrics

const toFiniteNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

// All days, months and hours are Indian Standard Time, whatever the device's timezone.
// IST is a fixed +05:30 with no daylight saving, so a plain offset is exact.
export const IST_ZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 330 * 60 * 1000;

// month is 0-11 and day is 0 (Sunday) to 6, like the Date getters
export function istParts(value) {
  const shifted = new Date(new Date(value).getTime() + IST_OFFSET_MS);
  if (Number.isNaN(shifted.getTime())) return null;
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    date: shifted.getUTCDate(),
    day: shifted.getUTCDay(),
    hour: shifted.getUTCHours(),
    key: shifted.toISOString().slice(0, 10), // YYYY-MM-DD
    input: shifted.toISOString().slice(0, 16), // for <input type="datetime-local">
  };
}

// Midnight IST; month and date may overflow, as with Date.UTC
export const istDate = (year, month, date = 1) =>
  new Date(Date.UTC(year, month, date) - IST_OFFSET_MS);

// Midnight IST on the Monday of the week that holds this date
export const weekStart = (value) => {
  const { year, month, date, day } = istParts(value);
  return istDate(year, month, date - ((day + 6) % 7));
};

// A datetime-local value typed as IST
export const fromISTInput = (value) => new Date(`${value}+05:30`);

// The date a trade is grouped and ordered by everywhere: when it was closed,
// or when it was opened if it has no close date yet
export const getTradeDate = (trade) => {
  for (const value of [trade?.exit_timestamp, trade?.entry_timestamp]) {
    const date = value?.toDate?.() || (value ? new Date(value) : null);
    if (date && !Number.isNaN(date.getTime())) return date;
  }
  return null;
};

/**
 * Get the gross realized PnL for a trade (excluding fees & funding).
 * If the trade has an events array with exit PnL values, sums those.
 * Otherwise falls back to trade.pnl.
 * @param {Object} trade
 * @returns {number}
 */
export function getTradeGrossPnL(trade) {
  if (Array.isArray(trade.events) && trade.events.length > 0) {
    const exitPnls = trade.events
      .filter(e => {
        const action = String(e.action || '');
        return !action.includes('ENTRY') && typeof e.pnl === 'number';
      })
      .map(e => e.pnl);
    if (exitPnls.length > 0) {
      return exitPnls.reduce((sum, v) => sum + v, 0);
    }
  }
  if (typeof trade.gross_pnl === 'number') return trade.gross_pnl;
  if (typeof trade.realized_gross_pnl === 'number') return trade.realized_gross_pnl;
  return typeof trade.pnl === 'number' ? trade.pnl : 0;
}

/**
 * Get the net realized PnL for a trade (gross PnL - trading_fees + funding_charges).
 * @param {Object} trade
 * @returns {number}
 */
export function getTradeNetPnL(trade) {
  const grossPnL = getTradeGrossPnL(trade);
  // Trading fees are stored as positive expenses. Funding is net cash flow:
  // positive values are funding received and negative values are funding paid.
  const fees = Math.abs(toFiniteNumber(trade.trading_fees));
  const funding = toFiniteNumber(trade.funding_charges);
  return grossPnL - fees + funding;
}

/**
 * Get the total realized Net PnL for a trade.
 * @param {Object} trade
 * @returns {number}
 */
export function getTradePnL(trade) {
  return getTradeNetPnL(trade);
}

/**
 * Get unrealized PnL for an open trade using a mark/current/exit price.
 * Returns 0 when the trade is not open or required market values are missing.
 * @param {Object} trade
 * @returns {number}
 */
export function getTradeUnrealizedPnL(trade) {
  if (trade?.status !== 'OPEN') return 0;

  const entryPrice = toFiniteNumber(trade.entry_price);
  const markPrice = toFiniteNumber(trade.mark_price ?? trade.current_price);
  const quantity = toFiniteNumber(trade.order_size);
  if (entryPrice <= 0 || markPrice <= 0 || quantity <= 0) return 0;

  const side = String(trade.entry_side || '').toLowerCase();
  const isLong = side === 'buy' || side === 'long';
  const isShort = side === 'sell' || side === 'short';
  if (!isLong && !isShort) return 0;

  return isLong
    ? (markPrice - entryPrice) * quantity
    : (entryPrice - markPrice) * quantity;
}

/**
 * Get realized PnL for closed and partially closed trades.
 * Open trades return 0; unrealized PnL is reported separately.
 * @param {Object} trade
 * @returns {number}
 */
export function getTradeRealizedPnL(trade) {
  if (trade?.status !== 'CLOSED' && trade?.status !== 'PARTIAL_CLOSED') return 0;
  return getTradeNetPnL(trade);
}

/**
 * Compare trade-level quantity with exit event quantities.
 * Returns an object describing mismatches so users can review data quality.
 * @param {Object} trade
 * @returns {{valid: boolean, tradeSize: number, exitSize: number, difference: number, warnings: string[]}}
 */
export function validateTradeQuantityConsistency(trade) {
  const tradeSize = toFiniteNumber(trade?.order_size);
  const exitEvents = Array.isArray(trade?.events)
    ? trade.events.filter(event => !String(event.action || '').includes('ENTRY'))
    : [];
  const exitSize = exitEvents.reduce(
    (total, event) => total + toFiniteNumber(event.order_size),
    0
  );
  const warnings = [];

  if (tradeSize > 0 && exitEvents.length > 0 && exitSize > 0) {
    const tolerance = Math.max(tradeSize * 0.0001, 0.0000001);
    if (Math.abs(tradeSize - exitSize) > tolerance) {
      warnings.push(`Exit event quantity (${exitSize}) differs from order size (${tradeSize}).`);
    }
  } else if (exitEvents.length > 0 && exitSize > 0 && tradeSize <= 0) {
    warnings.push('Order size is missing; exit event quantities cannot be reconciled.');
  }

  return {
    valid: warnings.length === 0,
    tradeSize,
    exitSize,
    difference: tradeSize - exitSize,
    warnings,
  };
}


/**
 * Calculate a trade return percentage from realized PnL and margin used.
 * This keeps the displayed PnL % aligned with the displayed PnL, including
 * trades where realized PnL is summed from exit events. If margin is not
 * available, fall back to a stored pnl_percentage value when valid.
 * @param {Object} trade
 * @returns {number}
 */
export function calculateTradePnLPercentage(trade) {
  const marginUsed = Number(trade?.margin_used);
  if (Number.isFinite(marginUsed) && marginUsed > 0) {
    return (getTradePnL(trade) / marginUsed) * 100;
  }

  const storedPercentage = Number(trade?.pnl_percentage);
  return Number.isFinite(storedPercentage) ? storedPercentage : 0;
}

/**
 * Calculate total PnL from an array of trades
 * @param {Array} trades - Array of trade objects
 * @returns {number} Total PnL
 */
export function calculateTotalPnL(trades) {
  return trades.reduce((total, trade) => {
    if (trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED') {
      return total + getTradePnL(trade);
    }
    return total;
  }, 0);
}

/**
 * Calculate win rate (percentage of winning trades)
 * @param {Array} trades - Array of trade objects
 * @returns {number} Win rate as percentage (0-100)
 */
export function calculateWinRate(trades) {
  const closedTrades = trades.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'));
  if (closedTrades.length === 0) return 0;

  const winningTrades = closedTrades.filter((t) => getTradePnL(t) > 0);
  return (winningTrades.length / closedTrades.length) * 100;
}

/**
 * Calculate average profit for winning trades
 * @param {Array} trades - Array of trade objects
 * @returns {number} Average profit
 */
export function calculateAverageProfit(trades) {
  const winningTrades = trades.filter(
    (t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED') && getTradePnL(t) > 0
  );
  if (winningTrades.length === 0) return 0;

  const totalProfit = winningTrades.reduce((sum, t) => sum + getTradePnL(t), 0);
  return totalProfit / winningTrades.length;
}

/**
 * Calculate average loss for losing trades
 * @param {Array} trades - Array of trade objects
 * @returns {number} Average loss (negative number)
 */
export function calculateAverageLoss(trades) {
  const losingTrades = trades.filter(
    (t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED') && getTradePnL(t) < 0
  );
  if (losingTrades.length === 0) return 0;

  const totalLoss = losingTrades.reduce((sum, t) => sum + getTradePnL(t), 0);
  return totalLoss / losingTrades.length;
}

/**
 * Get the best trade (highest PnL)
 * @param {Array} trades - Array of trade objects
 * @returns {Object|null} Best trade object
 */
export function getBestTrade(trades) {
  const closedTrades = trades.filter(
    (t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'
  );
  if (closedTrades.length === 0) return null;

  return closedTrades.reduce((best, current) =>
    getTradePnL(current) > getTradePnL(best) ? current : best
  );
}

/**
 * Get the worst trade (lowest PnL)
 * @param {Array} trades - Array of trade objects
 * @returns {Object|null} Worst trade object
 */
export function getWorstTrade(trades) {
  const closedTrades = trades.filter(
    (t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'
  );
  if (closedTrades.length === 0) return null;

  return closedTrades.reduce((worst, current) =>
    getTradePnL(current) < getTradePnL(worst) ? current : worst
  );
}

/**
 * Calculate cumulative PnL over time
 * @param {Array} trades - Array of trade objects (should be sorted by date)
 * @returns {Array} Array of {date, cumulativePnL} objects
 */
export function calculateCumulativePnL(trades) {
  const closedTrades = trades
    .filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
    .sort((a, b) => getTradeDate(a) - getTradeDate(b));

  let cumulative = 0;
  return closedTrades.map((trade) => {
    cumulative += getTradePnL(trade);
    const date = getTradeDate(trade) || new Date();
    return {
      date,
      cumulativePnL: cumulative,
      trade,
    };
  });
}

/**
 * Calculate account equity after each realized trade.
 * Uses the first available starting balance, then the supplied startingBalance.
 * @param {Array} trades
 * @param {number} startingBalance
 * @returns {Array<{date: Date|null, trade: Object|null, pnl: number, equity: number}>}
 */
export function calculateAccountEquity(trades, startingBalance = 0) {
  const closedTrades = [...trades]
    .filter(trade => trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED')
    .sort((a, b) => {
      const dateA = getTradeDate(a);
      const dateB = getTradeDate(b);
      return (dateA?.getTime() || 0) - (dateB?.getTime() || 0);
    });

  const balanceFromTrade = closedTrades
    .map(trade => trade.starting_balance ?? trade.account_starting_equity ?? trade.initial_account_balance)
    .find(value => toFiniteNumber(value) > 0);
  let equity = balanceFromTrade !== undefined
    ? toFiniteNumber(balanceFromTrade)
    : toFiniteNumber(startingBalance);

  return closedTrades.map(trade => {
    const pnl = getTradeRealizedPnL(trade);
    equity += pnl;
    return {
      date: getTradeDate(trade),
      trade,
      pnl,
      equity,
    };
  });
}

/**
 * Calculate current ending account equity.
 * @param {Array} trades
 * @param {number} startingBalance
 * @returns {number}
 */
export function calculateEndingAccountEquity(trades, startingBalance = 0) {
  const equityCurve = calculateAccountEquity(trades, startingBalance);
  if (equityCurve.length === 0) {
    const balanceFromTrade = trades
      .map(trade => trade.starting_balance ?? trade.account_starting_equity ?? trade.initial_account_balance)
      .find(value => toFiniteNumber(value) > 0);
    return balanceFromTrade !== undefined
      ? toFiniteNumber(balanceFromTrade)
      : toFiniteNumber(startingBalance);
  }
  return equityCurve[equityCurve.length - 1].equity;
}

/**
 * Calculate PnL aggregated by symbol, or by another trade field such as strategy_name
 * @param {Array} trades - Array of trade objects
 * @param {string} field - Trade field to group on; also the key holding the group name in each row
 * @returns {Array} Array of { [field], pnl, ... } objects
 */
export function calculatePnLBySymbol(trades, field = 'symbol') {
  const symbolMap = {};

  trades.forEach((trade) => {
    if (trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED') {
      const symbol = trade[field] || 'Unknown';
      if (!symbolMap[symbol]) {
        symbolMap[symbol] = { 
          pnl: 0, 
          count: 0, 
          wins: 0,
          grossProfit: 0,
          grossLoss: 0,
          bestTrade: -Infinity,
          worstTrade: Infinity,
          fees: 0,
          funding: 0,
          trades: []
        };
      }
      
      const pnl = getTradePnL(trade);
      symbolMap[symbol].pnl += pnl;
      symbolMap[symbol].count += 1;
      
      if (pnl > 0) {
        symbolMap[symbol].wins += 1;
        symbolMap[symbol].grossProfit += pnl;
      } else {
        symbolMap[symbol].grossLoss += Math.abs(pnl);
      }
      
      if (pnl > symbolMap[symbol].bestTrade) symbolMap[symbol].bestTrade = pnl;
      if (pnl < symbolMap[symbol].worstTrade) symbolMap[symbol].worstTrade = pnl;
      symbolMap[symbol].fees += Math.abs(toFiniteNumber(trade.trading_fees));
      symbolMap[symbol].funding += (trade.funding_charges || 0);
      symbolMap[symbol].trades.push(trade);
    }
  });

  return Object.entries(symbolMap).map(([symbol, data]) => ({
    [field]: symbol,
    pnl: data.pnl,
    tradeCount: data.count,
    winRate: (data.wins / data.count) * 100,
    avgPnL: data.pnl / data.count,
    profitFactor: data.grossLoss === 0 ? (data.grossProfit > 0 ? Infinity : null) : data.grossProfit / data.grossLoss,
    bestTrade: data.bestTrade,
    worstTrade: data.worstTrade,
    avgWin: calculateAverageProfit(data.trades),
    avgLoss: calculateAverageLoss(data.trades),
    fees: data.fees,
    funding: data.funding,
    maxDrawdown: calculateMaxDrawdown(data.trades)
  }));
}

/**
 * Calculate detailed performance metrics broken down by month
 * @param {Array} trades - Array of trade objects (already filtered by year)
 * @returns {Array} Array of 12 month statistics objects
 */
export function calculateMonthlyBreakdown(trades) {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Initialize 12 months with zeroed stats
  const monthlyStats = monthNames.map((name, index) => ({
    month: name,
    monthIndex: index,
    tradeCount: 0,
    pnl: 0,
    wins: 0,
    losses: 0,
    funding: 0,
    fees: 0,
    winningTrades: [],
    losingTrades: [],
  }));

  const closedTrades = trades.filter(t => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED');

  closedTrades.forEach(trade => {
    const date = getTradeDate(trade);
    if (!date) return;
    const monthIndex = istParts(date).month;

    if (monthIndex >= 0 && monthIndex < 12) {
      const stats = monthlyStats[monthIndex];
      const pnl = getTradePnL(trade);
      stats.tradeCount += 1;
      stats.pnl += pnl;
      stats.funding += (trade.funding_charges || 0);
      stats.fees += Math.abs(toFiniteNumber(trade.trading_fees));

      if (pnl > 0) {
        stats.wins += 1;
        stats.winningTrades.push(trade);
      } else if (pnl < 0) {
        stats.losses += 1;
        stats.losingTrades.push(trade);
      }
    }
  });

  // Calculate derived metrics for each month
  return monthlyStats.map(stats => {
    const winRate = stats.tradeCount > 0 ? (stats.wins / stats.tradeCount) * 100 : 0;
    const avgPnL = stats.tradeCount > 0 ? stats.pnl / stats.tradeCount : 0;

    // Calculate R:R for the month
    let rrRatio = null;
    if (stats.winningTrades.length > 0 && stats.losingTrades.length > 0) {
      const avgWin = stats.winningTrades.reduce((sum, t) => sum + getTradePnL(t), 0) / stats.winningTrades.length;
      const avgLoss = stats.losingTrades.reduce((sum, t) => sum + getTradePnL(t), 0) / stats.losingTrades.length;
      rrRatio = Math.abs(avgWin / avgLoss);
    } else if (stats.winningTrades.length > 0 && stats.losingTrades.length === 0) {
      rrRatio = Infinity;
    }

    return {
      ...stats,
      winRate,
      avgPnL,
      rrRatio,
      // Remove temporary arrays used for R:R calculation
      winningTrades: undefined,
      losingTrades: undefined,
    };
  });
}

/**
 * Calculate fees mapped by date
 * @param {Array} trades - Array of trade objects
 * @returns {Object} Map of "YYYY-MM-DD" -> totalFees
 */
export function calculateDailyFeesMap(trades) {
  const dailyMap = {};
  trades.forEach(trade => {
    const date = getTradeDate(trade);
    if (!date) return;
    const dateKey = istParts(date).key;
    dailyMap[dateKey] = (dailyMap[dateKey] || 0) + Math.abs(toFiniteNumber(trade.trading_fees));
  });
  return dailyMap;
}

/**
 * Calculate total fees paid
 *
 *
 * @param {Array} trades - Array of trade objects
 * @returns {number} Total fees
 */
export function calculateTotalFees(trades) {
  return trades.reduce((total, trade) => {
    return total + Math.abs(toFiniteNumber(trade.trading_fees));
  }, 0);
}

/**
 * Calculate average fee per trade
 * @param {Array} trades - Array of trade objects
 * @returns {number} Average fee
 */
export function calculateAverageFeePerTrade(trades) {
  const closedTrades = trades.filter(t => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED');
  if (closedTrades.length === 0) return 0;
  return calculateTotalFees(closedTrades) / closedTrades.length;
}

/**
 * Calculate fee to gross PnL ratio (Cost of doing business)
 * @param {Array} trades - Array of trade objects
 * @returns {number|null} Ratio as percentage
 */
export function calculateFeeToPnLRatio(trades) {
  const closedTrades = trades.filter(t => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED');
  if (closedTrades.length === 0) return null;

  const totalFees = calculateTotalFees(closedTrades);
  const grossPnL = closedTrades.reduce((sum, t) => sum + getTradeGrossPnL(t), 0);

  if (grossPnL === 0) return null;
  return (totalFees / Math.abs(grossPnL)) * 100;
}

/**
 * Calculate total funding charges
 * @param {Array} trades - Array of trade objects
 * @returns {number} Total funding charges
 */
export function calculateTotalFunding(trades) {
  return trades.reduce((total, trade) => {
    if (typeof trade.funding_charges === 'number') {
      return total + trade.funding_charges;
    }
    return total;
  }, 0);
}

/**
 * Calculate win/loss streaks
 * @param {Array} trades - Array of trade objects
 * @returns {Object} Streak statistics
 */
export function calculateStreaks(trades) {
  const closedTrades = trades
    .filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
    .sort((a, b) => getTradeDate(a) - getTradeDate(b));

  if (closedTrades.length === 0) {
    return {
      currentStreak: 0,
      currentStreakType: null,
      longestWinStreak: 0,
      longestLossStreak: 0,
    };
  }

  let currentStreak = 0;
  let currentStreakType = null;
  let longestWinStreak = 0;
  let longestLossStreak = 0;
  let tempWinStreak = 0;
  let tempLossStreak = 0;

  closedTrades.forEach((trade) => {
    const isWin = getTradePnL(trade) > 0;

    if (isWin) {
      tempWinStreak++;
      tempLossStreak = 0;

      if (tempWinStreak > longestWinStreak) {
        longestWinStreak = tempWinStreak;
      }

      // Update current streak
      currentStreak = tempWinStreak;
      currentStreakType = 'win';
    } else {
      tempLossStreak++;
      tempWinStreak = 0;

      if (tempLossStreak > longestLossStreak) {
        longestLossStreak = tempLossStreak;
      }

      // Update current streak
      currentStreak = tempLossStreak;
      currentStreakType = 'loss';
    }
  });

  return {
    currentStreak,
    currentStreakType, // 'win' or 'loss'
    longestWinStreak,
    longestLossStreak,
  };
}

/**
 * Calculate performance metrics by time (Day of Week, Hour of Day)
 * @param {Array} trades - Array of trade objects
 * @returns {Object} { byDay: Array, byHour: Array }
 */
export function calculateTimeBasedPerformance(trades) {
  const closedTrades = trades.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'));

  // Initialize buckets
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayBuckets = days.map(day => ({ name: day, pnl: 0, wins: 0, total: 0 }));
  const hourBuckets = Array(24).fill(0).map((_, i) => ({
    hour: i,
    label: `${i.toString().padStart(2, '0')}:00`,
    pnl: 0,
    wins: 0,
    total: 0
  }));

  closedTrades.forEach(trade => {
    const date = getTradeDate(trade);
    if (!date) return;
    const { day: dayIndex, hour: hourIndex } = istParts(date);
    const pnl = getTradePnL(trade);

    // Update Day Bucket
    dayBuckets[dayIndex].pnl += pnl;
    dayBuckets[dayIndex].total += 1;
    if (pnl > 0) dayBuckets[dayIndex].wins += 1;

    // Update Hour Bucket
    hourBuckets[hourIndex].pnl += pnl;
    hourBuckets[hourIndex].total += 1;
    if (pnl > 0) hourBuckets[hourIndex].wins += 1;
  });

  // Calculate Win Rates and format final data
  const byDay = dayBuckets.map(d => ({
    ...d,
    winRate: d.total > 0 ? (d.wins / d.total) * 100 : 0
  }));

  // For chart display, maybe better to start with Monday?
  // Let's rotate so Monday is first (Index 1)
  const byDaySorted = [...byDay.slice(1), byDay[0]];

  const byHour = hourBuckets.map(h => ({
    ...h,
    winRate: h.total > 0 ? (h.wins / h.total) * 100 : 0
  }));

  return { byDay: byDaySorted, byHour };
}

/**
 * Drawdown of cumulative net PnL: how far it sits below its highest point so far.
 * The first peak is zero, dated at the first closed trade. Amounts are positive;
 * series values are zero or negative, ready to plot.
 * longestDays runs from a peak until it is regained, or to the last trade if it never is.
 * Percentages compound each trade's return on the balance before it (remaining_margin,
 * recorded after the close), so deposits are not gains and one stretch of bad balances
 * cannot rescale a whole fall. They are null when no trade has a balance. The largest
 * percentage can come from a different fall than the largest amount.
 * @param {Array} trades
 */
export function calculateDrawdown(trades) {
  const points = calculateCumulativePnL(trades);
  let peak = 0;
  let peakDate = points[0]?.date ?? null;
  let underwater = false;
  let longestDays = 0;
  let worst = { amount: 0, pct: null, peakDate: null, troughDate: null, recoveryDate: null };
  let worstPct = { pct: null, peakDate: null, troughDate: null };
  let index = 1; // growth of one unit of capital
  let indexPeak = 1;
  let indexPeakDate = peakDate;
  // balance minus PnL so far only moves on deposits and withdrawals, so smoothing that
  // (the trade and two either side) drops a bad record without blurring real PnL moves
  const bases = points.map(({ trade, cumulativePnL }) => {
    const balance = Number(trade.remaining_margin);
    return balance > 0 ? balance - cumulativePnL : null;
  });
  const balanceAt = (i) => {
    const nearby = bases.slice(Math.max(i - 2, 0), i + 3).filter((v) => v !== null);
    return nearby.length ? percentile(nearby, 50) + points[i].cumulativePnL : null;
  };

  const series = points.map(({ date, cumulativePnL }, i) => {
    const amount = peak - cumulativePnL;
    // whole IST calendar days, so it agrees with the dates shown
    if (underwater) longestDays = Math.max(longestDays, (Date.parse(istParts(date).key) - Date.parse(istParts(peakDate).key)) / 86400000);
    underwater = amount > 1e-9; // tolerate float error when the peak is exactly regained
    if (!underwater) {
      if (worst.peakDate === peakDate && !worst.recoveryDate) worst.recoveryDate = date;
      peak = Math.max(peak, cumulativePnL);
      peakDate = date;
    }
    const pnl = cumulativePnL - (points[i - 1]?.cumulativePnL ?? 0);
    const balanceBefore = balanceAt(i) === null ? 0 : balanceAt(i) - pnl;
    if (balanceBefore > 0) index *= 1 + pnl / balanceBefore;
    if (index >= indexPeak - 1e-9) {
      indexPeak = Math.max(indexPeak, index);
      indexPeakDate = date;
    }
    const pct = balanceAt(i) === null ? null : Math.max(0, (1 - index / indexPeak) * 100);
    if (underwater && amount > worst.amount) {
      worst = { amount, pct, peakDate, troughDate: date, recoveryDate: null };
    }
    if (pct > (worstPct.pct ?? 0)) {
      worstPct = { pct, peakDate: indexPeakDate, troughDate: date };
    }
    return { date, drawdown: underwater ? -amount : 0, drawdownPct: pct && -pct };
  });
  const hasPct = series.some((point) => point.drawdownPct !== null);

  return {
    series,
    maxDrawdown: worst.amount,
    peakDate: worst.peakDate,
    troughDate: worst.troughDate,
    recoveryDate: worst.recoveryDate,
    currentDrawdown: underwater ? -series[series.length - 1].drawdown : 0,
    maxDrawdownAmountPct: worst.pct,
    maxDrawdownPct: hasPct ? (worstPct.pct ?? 0) : null,
    maxPctPeakDate: worstPct.peakDate,
    maxPctTroughDate: worstPct.troughDate,
    currentDrawdownPct: hasPct ? Math.abs(series[series.length - 1].drawdownPct ?? 0) : null,
    longestDays,
    recoveryFactor: worst.amount > 0 ? calculateTotalPnL(trades) / worst.amount : null,
  };
}

/**
 * Calculate Maximum Drawdown (absolute currency value)
 * @param {Array} trades - Array of trade objects
 * @returns {number} Maximum drawdown amount (positive number representing the drop)
 */
export function calculateMaxDrawdown(trades) {
  return calculateDrawdown(trades).maxDrawdown;
}

/**
 * Calculate Realized Risk/Reward Ratio (Avg Win / Avg Loss)
 * @param {Array} trades - Array of trade objects
 * @returns {number} Risk Reward Ratio (e.g. 1.5)
 */
export function calculateRiskRewardRatio(trades) {
  const avgWin = calculateAverageProfit(trades);
  const avgLoss = calculateAverageLoss(trades);

  if (avgLoss === 0) return avgWin > 0 ? Infinity : null;

  return Math.abs(avgWin / avgLoss);
}

/**
 * Calculate Profit Factor (Gross Profit / Gross Loss)
 * @param {Array} trades - Array of trade objects
 * @returns {number} Profit Factor
 */
export function calculateProfitFactor(trades) {
  const closedTrades = trades.filter(t => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'));

  const grossProfit = closedTrades
    .filter(t => getTradePnL(t) > 0)
    .reduce((sum, t) => sum + getTradePnL(t), 0);

  const grossLoss = closedTrades
    .filter(t => getTradePnL(t) < 0)
    .reduce((sum, t) => sum + Math.abs(getTradePnL(t)), 0);

  if (grossLoss === 0) return grossProfit > 0 ? Infinity : null;

  return grossProfit / grossLoss;
}

/**
 * Calculate PnL mapped by date
 * @param {Array} trades - Array of trade objects
 * @returns {Object} Map of "YYYY-MM-DD" -> totalPnL
 */
export function calculateDailyPnLMap(trades) {
  const dailyMap = {};
  trades.forEach(trade => {
    if (trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED') {
      const date = getTradeDate(trade);
      if (!date) return;
      const dateKey = istParts(date).key;
      dailyMap[dateKey] = (dailyMap[dateKey] || 0) + getTradePnL(trade);
    }
  });
  return dailyMap;
}

/**
 * Calculate PnL mapped by week, Monday to Sunday
 * @param {Array} trades - Array of trade objects
 * @returns {Object} Map of the Monday's "YYYY-MM-DD" -> totalPnL
 */
export function calculateWeeklyPnLMap(trades) {
  const weeklyMap = {};
  Object.entries(calculateDailyPnLMap(trades)).forEach(([dateKey, pnl]) => {
    const { key } = istParts(weekStart(dateKey));
    weeklyMap[key] = (weeklyMap[key] || 0) + pnl;
  });
  return weeklyMap;
}

/**
 * Calculate daily-based statistics
 * @param {Object} dailyPnLMap - Map of "YYYY-MM-DD" -> totalPnL
 * @returns {Object} Daily statistics
 */
export function calculateDailyStats(dailyPnLMap) {
  const values = Object.values(dailyPnLMap);
  const tradingDays = values.length;
  if (tradingDays === 0) {
    return {
      tradingDays: 0,
      winningDays: 0,
      lossDays: 0,
      maxProfitDay: 0,
      maxLossDay: 0,
      avgDailyPnL: 0,
    };
  }

  const winningDays = values.filter(v => v > 0).length;
  const lossDays = values.filter(v => v < 0).length;
  const maxProfitDay = Math.max(...values);
  const maxLossDay = Math.min(...values);
  const totalPnL = values.reduce((sum, v) => sum + v, 0);

  return {
    tradingDays,
    winningDays,
    lossDays,
    maxProfitDay,
    maxLossDay,
    avgDailyPnL: totalPnL / tradingDays,
  };
}

/**
 * Calculate gross totals (profit and loss)
 * @param {Array} trades - Array of trade objects
 * @returns {Object} { totalProfit, totalLoss }
 */
export function calculateGrossTotals(trades) {
  const closedTrades = trades.filter(t => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED');
  const totalProfit = closedTrades
    .filter(t => getTradeGrossPnL(t) > 0)
    .reduce((sum, t) => sum + getTradeGrossPnL(t), 0);
  const totalLoss = closedTrades
    .filter(t => getTradeGrossPnL(t) < 0)
    .reduce((sum, t) => sum + getTradeGrossPnL(t), 0);

  return { totalProfit, totalLoss };
}

/**
 * Calculate average profit and loss per day
 * @param {Object} dailyPnLMap - Map of "YYYY-MM-DD" -> totalPnL
 * @returns {Object} { avgProfitDay, avgLossDay }
 */
export function calculateDailyAverages(dailyPnLMap) {
  const values = Object.values(dailyPnLMap);
  const winningDays = values.filter(v => v > 0);
  const lossDays = values.filter(v => v < 0);

  return {
    avgProfitDay: winningDays.length > 0 ? winningDays.reduce((sum, v) => sum + v, 0) / winningDays.length : 0,
    avgLossDay: lossDays.length > 0 ? lossDays.reduce((sum, v) => sum + v, 0) / lossDays.length : 0,
  };
}

/**
 * Calculate the history of streaks for charting
 * @param {Array} trades - Array of trade objects
 * @returns {Array} Array of { date, count } where count is positive for wins, negative for losses
 */
export function calculateStreakHistory(trades) {
  const closedTrades = trades
    .filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
    .sort((a, b) => getTradeDate(a) - getTradeDate(b));

  if (closedTrades.length === 0) return [];

  const history = [];
  let currentCount = 0;
  let currentType = null; // 'win' or 'loss'

  closedTrades.forEach(trade => {
    const isWin = getTradePnL(trade) > 0;
    const type = isWin ? 'win' : 'loss';

    if (type === currentType) {
      currentCount++;
    } else {
      currentType = type;
      currentCount = 1;
    }

    const date = getTradeDate(trade) || new Date();

    history.push({
      date,
      count: isWin ? currentCount : -currentCount
    });
  });

  return history;
}

/**
 * Calculate the distribution of streak lengths
 * @param {Array} trades - Array of trade objects
 * @returns {Object} { win: { length: count }, loss: { length: count } }
 */
export function calculateStreakDistribution(trades) {
  const closedTrades = trades
    .filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
    .sort((a, b) => getTradeDate(a) - getTradeDate(b));

  if (closedTrades.length === 0) return { win: {}, loss: {} };

  const distribution = { win: {}, loss: {} };
  let currentStreak = 0;
  let currentType = null;

  closedTrades.forEach(trade => {
    const type = getTradePnL(trade) > 0 ? 'win' : 'loss';
    if (type === currentType) {
      currentStreak++;
    } else {
      if (currentType) {
        distribution[currentType][currentStreak] = (distribution[currentType][currentStreak] || 0) + 1;
      }
      currentType = type;
      currentStreak = 1;
    }
  });

  if (currentType) {
    distribution[currentType][currentStreak] = (distribution[currentType][currentStreak] || 0) + 1;
  }


  return distribution;
}

/**
 * Calculate the Sharpe Ratio (risk-adjusted return)
 * @param {Array} trades - Array of trade objects
 * @returns {number} Annualized Sharpe Ratio
 */
export function calculateSharpeRatio(trades) {
  const dailyPnLMap = calculateDailyPnLMap(trades);
  const values = Object.values(dailyPnLMap);

  if (values.length === 0) return 0;

  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
  const stdDev = Math.sqrt(variance);

  if (stdDev === 0) return 0;

  const dailySharpe = mean / stdDev;
  // Annualize for 24/7 trading (sqrt of 365 days)
  return dailySharpe * Math.sqrt(365);
}

/**
 * Years that have trades, newest first. Falls back to the current IST year when there
 * are none, so a year picker never opens on an empty year.
 * @param {Array} trades
 * @returns {number[]}
 */
export function getTradeYears(trades) {
  const years = new Set();
  trades.forEach((trade) => {
    const date = getTradeDate(trade);
    if (date) years.add(istParts(date).year);
  });
  if (years.size === 0) years.add(istParts(new Date()).year);
  return [...years].sort((a, b) => b - a);
}

/**
 * Average net PnL per closed trade.
 * @param {Array} trades
 * @returns {number}
 */
export function calculateExpectancy(trades) {
  const count = trades.filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED').length;
  return count ? calculateTotalPnL(trades) / count : 0;
}

/**
 * Long vs short results, by entry side (buy/long, sell/short).
 * @param {Array} trades
 * @returns {Array<{side: string, count: number, winRate: number, pnl: number, expectancy: number, profitFactor: number|null}>}
 */
export function calculateSideStats(trades) {
  const sides = [['Long', ['buy', 'long']], ['Short', ['sell', 'short']]];
  return sides.map(([side, names]) => {
    const matching = trades.filter(
      (t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
        && names.includes(String(t.entry_side || '').toLowerCase())
    );
    return {
      side,
      count: matching.length,
      winRate: calculateWinRate(matching),
      pnl: calculateTotalPnL(matching),
      expectancy: calculateExpectancy(matching),
      profitFactor: calculateProfitFactor(matching),
    };
  });
}

/**
 * Percentile with linear interpolation, used to keep outliers from stretching chart axes.
 * @param {number[]} values
 * @param {number} p - 0 to 100
 * @returns {number} 0 when there are no values
 */
export function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (p / 100) * (sorted.length - 1);
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  return sorted[low] + (sorted[high] - sorted[low]) * (rank - low);
}

const niceStep = (rawStep) => {
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const fraction = rawStep / magnitude;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * magnitude;
};

/**
 * Histogram over the 1st-99th percentile range; values outside it are counted in the
 * end bins, so a few extreme values cannot squash everything into two bars.
 * @param {number[]} values
 * @returns {{bins: Array<{start: number, end: number, count: number}>, min: number, max: number, binSize: number, below: number, above: number}}
 */
export function buildHistogram(values) {
  if (values.length === 0) return { bins: [], min: 0, max: 0, binSize: 0, below: 0, above: 0 };
  const low = Math.min(percentile(values, 1), 0);
  const high = Math.max(percentile(values, 99), 0);
  const binSize = niceStep((high - low || 10) / 20);
  const min = Math.floor(low / binSize) * binSize;
  const max = Math.max(Math.ceil(high / binSize) * binSize, min + binSize);
  const bins = Array.from({ length: Math.round((max - min) / binSize) }, (_, i) => ({
    start: min + i * binSize,
    end: min + (i + 1) * binSize,
    count: 0,
  }));
  values.forEach((value) => {
    const index = Math.min(Math.max(Math.floor((value - min) / binSize), 0), bins.length - 1);
    bins[index].count += 1;
  });
  return {
    bins,
    min,
    max,
    binSize,
    below: values.filter((v) => v < min).length,
    above: values.filter((v) => v > max).length,
  };
}

const REPLAY_STEPS = { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '2h': 120, '4h': 240, '1d': 1440 };
const REPLAY_PAD = 10; // candles shown before the entry and after the exit

const toMillis = (value) => {
  const ms = (value?.toDate?.() ?? new Date(value ?? NaN)).getTime();
  return Number.isNaN(ms) ? null : ms;
};

/**
 * Entries and exits of a futures trade, oldest first. Uses the events array and falls back
 * to the trade's own fields for whatever it lacks. Sizes are in contracts; Infinity closes the rest.
 * @returns {Array<{type: 'entry'|'partial'|'exit', time: number, price: number, size: number, pnl: number|undefined}>}
 */
export function getTradeFills(trade) {
  const events = Array.isArray(trade.events) ? trade.events : [];
  const isEntry = (event) => String(event.action || '').includes('ENTRY');
  const entryTime = toMillis(trade.entry_timestamp);
  const closed = trade.status === 'CLOSED';

  const entries = events.filter(isEntry);
  const exits = events.filter((event) => !isEntry(event));
  if (!entries.length) entries.push({});
  if (!exits.length && closed) exits.push({});

  const byTime = (a, b) => a.time - b.time;
  const entryFills = entries.map((event) => ({
    type: 'entry',
    time: toMillis(event.timestamp) ?? entryTime,
    price: Number(event.price || trade.entry_execution_price || trade.entry_price),
    size: toFiniteNumber(event.order_size ?? trade.order_size),
  })).sort(byTime);
  const exitFills = exits.map((event) => {
    const partial = /PARTIAL|MILESTONE/.test(event.action);
    return {
      type: partial ? 'partial' : 'exit',
      time: Math.max(toMillis(event.timestamp) ?? toMillis(trade.exit_timestamp) ?? entryTime, entryFills[0].time),
      price: Number(event.price || trade.exit_execution_price || trade.exit_price),
      size: toFiniteNumber(event.order_size) || (partial ? 0 : Infinity),
      pnl: typeof event.pnl === 'number' ? event.pnl : undefined,
    };
  }).sort(byTime);
  // A closed trade holds nothing after its last exit, whatever sizes were recorded
  if (closed) Object.assign(exitFills.at(-1), { type: 'exit', size: Infinity });

  return [...entryFills, ...exitFills].sort(byTime);
}

/**
 * Time range and candle size for a replay, in ms. Runs to now while part of the trade is still open.
 * @returns {{start: number, end: number, resolution: string, step: number}}
 */
export function getReplayWindow(trade, now = Date.now()) {
  const fills = getTradeFills(trade);
  const held = fills.reduce((size, fill) => (fill.type === 'entry' ? size + fill.size : Math.max(0, size - fill.size)), 0);
  const from = fills[0].time;
  const to = trade.status === 'CLOSED' || (held === 0 && fills.at(-1).type !== 'entry') ? fills.at(-1).time : now;
  const sizes = Object.entries(REPLAY_STEPS);
  const [resolution, minutes] = sizes.find(([, size]) => (to - from) / (size * 60000) <= 150) ?? sizes.at(-1);
  const step = minutes * 60000;
  return { start: from - REPLAY_PAD * step, end: Math.min(now, to + REPLAY_PAD * step), resolution, step };
}

/**
 * State of a futures trade at each candle's close. PnL is an estimate before fees and funding
 * until a closed trade's last exit, then the journal's own net PnL.
 * @param {Object} trade
 * @param {Array<{time: number, close: number, high: number, low: number}>} candles - Oldest first, time = open in seconds
 * @param {number} contractValue - Coins per contract; order_size counts contracts
 * @param {number} step - Candle length in ms
 * @returns {Array<{time: number, close: number, high: number, low: number, pnl: number, state: 'before'|'open'|'exited'|'closed'}>}
 */
export function buildReplay(trade, candles, contractValue, step, now = Date.now()) {
  const fills = getTradeFills(trade);
  const closed = trade.status === 'CLOSED';
  const direction = ['buy', 'long'].includes(String(trade.entry_side).toLowerCase()) ? 1 : -1;
  const value = (price, entry, size) => (price - entry) * direction * size * contractValue;
  let next = 0;
  let size = 0;
  let entry = 0;
  let realized = 0;

  return candles.map(({ time: opened, close, high, low }, i) => {
    const time = Math.min(opened * 1000 + step, now);
    // Price history can stop before the recorded exit, so the last candle settles a closed trade
    const until = closed && i === candles.length - 1 ? Infinity : time;
    for (; fills[next]?.time <= until; next += 1) {
      const fill = fills[next];
      if (fill.type === 'entry') {
        entry = size + fill.size > 0 ? (entry * size + fill.price * fill.size) / (size + fill.size) : fill.price;
        size += fill.size;
      } else {
        const sold = Math.min(size, fill.size);
        realized += fill.pnl ?? value(fill.price, entry, sold);
        size -= sold;
      }
    }
    const done = next === fills.length;
    const state = next === 0 ? 'before' : closed && done ? 'closed' : size === 0 && done ? 'exited' : 'open';
    const pnl = state === 'closed' ? getTradeNetPnL(trade) : realized + value(close, entry, size);
    return { time, close, high, low, pnl, state };
  });
}
