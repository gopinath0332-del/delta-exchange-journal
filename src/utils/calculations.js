// Utility functions for calculating trading statistics and metrics

const toFiniteNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const getTradeDate = (trade) => {
  const raw = trade?.exit_timestamp?.toDate?.()
    || (trade?.exit_timestamp ? new Date(trade.exit_timestamp) : null)
    || trade?.entry_timestamp?.toDate?.()
    || (trade?.entry_timestamp ? new Date(trade.entry_timestamp) : null);
  return raw instanceof Date && !Number.isNaN(raw.getTime()) ? raw : null;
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
 * Calculate statistics by strategy
 * @param {Array} trades - Array of trade objects
 * @returns {Object} Object with strategy names as keys and stats as values
 */
export function calculateStrategyStats(trades) {
  const closedTrades = trades.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'));
  const strategyStats = {};

  closedTrades.forEach((trade) => {
    const strategyName = trade.strategy_name || 'Unknown';

    if (!strategyStats[strategyName]) {
      strategyStats[strategyName] = {
        totalTrades: 0,
        winningTrades: 0,
        losingTrades: 0,
        totalPnL: 0,
        winRate: 0,
        averagePnL: 0,
      };
    }

    const stats = strategyStats[strategyName];
    stats.totalTrades += 1;

    const pnl = getTradePnL(trade);
    stats.totalPnL += pnl;
    if (pnl > 0) {
      stats.winningTrades += 1;
    } else if (pnl < 0) {
      stats.losingTrades += 1;
    }
  });

  // Calculate derived metrics
  Object.values(strategyStats).forEach((stats) => {
    stats.winRate =
      stats.totalTrades > 0
        ? (stats.winningTrades / stats.totalTrades) * 100
        : 0;
    stats.averagePnL =
      stats.totalTrades > 0 ? stats.totalPnL / stats.totalTrades : 0;
  });

  return strategyStats;
}

/**
 * Calculate cumulative PnL over time
 * @param {Array} trades - Array of trade objects (should be sorted by date)
 * @returns {Array} Array of {date, cumulativePnL} objects
 */
export function calculateCumulativePnL(trades) {
  const closedTrades = trades
    .filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
    .sort((a, b) => {
      const rawA = a.exit_timestamp?.toDate?.() || (a.exit_timestamp ? new Date(a.exit_timestamp) : null);
      const rawB = b.exit_timestamp?.toDate?.() || (b.exit_timestamp ? new Date(b.exit_timestamp) : null);
      const dateA = (rawA && !isNaN(rawA)) ? rawA : (a.entry_timestamp?.toDate?.() || new Date(a.entry_timestamp));
      const dateB = (rawB && !isNaN(rawB)) ? rawB : (b.entry_timestamp?.toDate?.() || new Date(b.entry_timestamp));
      return dateA - dateB;
    });

  let cumulative = 0;
  return closedTrades.map((trade) => {
    cumulative += getTradePnL(trade);
    const rawExit = trade.exit_timestamp?.toDate?.() || (trade.exit_timestamp ? new Date(trade.exit_timestamp) : null);
    const rawEntry = trade.entry_timestamp?.toDate?.() || (trade.entry_timestamp ? new Date(trade.entry_timestamp) : null);
    const date = (rawExit && !isNaN(rawExit)) ? rawExit : rawEntry || new Date();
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
 * Calculate PnL aggregated by symbol
 * @param {Array} trades - Array of trade objects
 * @returns {Array} Array of { symbol, pnl } objects
 */
export function calculatePnLBySymbol(trades) {
  const symbolMap = {};

  trades.forEach((trade) => {
    if (trade.status === 'CLOSED' || trade.status === 'PARTIAL_CLOSED') {
      const symbol = trade.symbol || 'Unknown';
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
          funding: 0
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
      symbolMap[symbol].fees += (trade.trading_fees || 0);
      symbolMap[symbol].funding += (trade.funding_charges || 0);
    }
  });

  return Object.entries(symbolMap).map(([symbol, data]) => ({
    symbol,
    pnl: data.pnl,
    tradeCount: data.count,
    winRate: (data.wins / data.count) * 100,
    avgPnL: data.pnl / data.count,
    profitFactor: data.grossLoss === 0 ? (data.grossProfit > 0 ? Infinity : null) : data.grossProfit / data.grossLoss,
    bestTrade: data.bestTrade,
    worstTrade: data.worstTrade,
    fees: data.fees,
    funding: data.funding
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
    const rawExit = trade.exit_timestamp?.toDate?.() || (trade.exit_timestamp ? new Date(trade.exit_timestamp) : null);
    const rawEntry = trade.entry_timestamp?.toDate?.() || (trade.entry_timestamp ? new Date(trade.entry_timestamp) : null);
    const exitDate = (rawExit && !isNaN(rawExit)) ? rawExit : rawEntry;
    if (!exitDate || isNaN(exitDate)) return;
    const monthIndex = exitDate.getMonth();

    if (monthIndex >= 0 && monthIndex < 12) {
      const stats = monthlyStats[monthIndex];
      const pnl = getTradePnL(trade);
      stats.tradeCount += 1;
      stats.pnl += pnl;
      stats.funding += (trade.funding_charges || 0);
      stats.fees += (trade.trading_fees || 0);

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
    const rawExit = trade.exit_timestamp?.toDate?.() || (trade.exit_timestamp ? new Date(trade.exit_timestamp) : null);
    const rawEntry = trade.entry_timestamp?.toDate?.() || (trade.entry_timestamp ? new Date(trade.entry_timestamp) : null);
    const date = (rawExit && !isNaN(rawExit)) ? rawExit : rawEntry;
    if (!date || isNaN(date)) return;
    const dateKey = date.toISOString().split('T')[0];
    dailyMap[dateKey] = (dailyMap[dateKey] || 0) + (trade.trading_fees || 0);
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
    .sort((a, b) => {
      const rawA = a.exit_timestamp?.toDate?.() || (a.exit_timestamp ? new Date(a.exit_timestamp) : null);
      const rawB = b.exit_timestamp?.toDate?.() || (b.exit_timestamp ? new Date(b.exit_timestamp) : null);
      const dateA = (rawA && !isNaN(rawA)) ? rawA : (a.entry_timestamp?.toDate?.() || new Date(a.entry_timestamp));
      const dateB = (rawB && !isNaN(rawB)) ? rawB : (b.entry_timestamp?.toDate?.() || new Date(b.entry_timestamp));
      return dateA - dateB;
    });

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
 * Get the current active streak details
 * @param {Array} trades - Array of trade objects
 * @returns {Object} Current streak information
 */
export function getCurrentStreak(trades) {
  const streaks = calculateStreaks(trades);

  return {
    count: streaks.currentStreak,
    type: streaks.currentStreakType,
    emoji: streaks.currentStreakType === 'win' ? '🔥' : '❄️',
    message: streaks.currentStreakType === 'win'
      ? `${streaks.currentStreak} consecutive wins!`
      : streaks.currentStreakType === 'loss'
      ? `${streaks.currentStreak} consecutive losses`
      : 'No trades yet',
  };
}

/**
 * Calculate daily performance data for calendar heatmap
 * @param {Array} trades - Array of trade objects
 * @param {number} daysToShow - Number of days to show (default 365)
 * @returns {Array} Array of {date, pnl, tradeCount, color, trades} objects
 */
export function calculateDailyPerformance(trades, daysToShow = 365) {
  const closedTrades = trades.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'));

  // Create a map of date -> {pnl, count, trades}
  const dailyData = {};

  closedTrades.forEach((trade) => {
    const rawExit = trade.exit_timestamp?.toDate?.() || (trade.exit_timestamp ? new Date(trade.exit_timestamp) : null);
    const rawEntry = trade.entry_timestamp?.toDate?.() || (trade.entry_timestamp ? new Date(trade.entry_timestamp) : null);
    const exitDate = (rawExit && !isNaN(rawExit)) ? rawExit : rawEntry;
    if (!exitDate || isNaN(exitDate)) return;
    const dateKey = exitDate.toISOString().split('T')[0]; // YYYY-MM-DD

    if (!dailyData[dateKey]) {
      dailyData[dateKey] = {
        pnl: 0,
        tradeCount: 0,
        trades: [],
      };
    }

    dailyData[dateKey].pnl += getTradePnL(trade);
    dailyData[dateKey].tradeCount += 1;
    dailyData[dateKey].trades.push(trade);
  });

  // Generate array for last N days
  const result = [];
  const today = new Date();

  for (let i = daysToShow - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateKey = date.toISOString().split('T')[0];

    const dayData = dailyData[dateKey] || { pnl: 0, tradeCount: 0, trades: [] };

    // Determine color intensity based on PnL
    let color = 'neutral';
    let intensity = 0;

    if (dayData.tradeCount > 0) {
      if (dayData.pnl > 0) {
        color = 'profit';
        // Scale intensity based on PnL (you can adjust these thresholds)
        if (dayData.pnl > 500) intensity = 4;
        else if (dayData.pnl > 200) intensity = 3;
        else if (dayData.pnl > 50) intensity = 2;
        else intensity = 1;
      } else if (dayData.pnl < 0) {
        color = 'loss';
        if (dayData.pnl < -500) intensity = 4;
        else if (dayData.pnl < -200) intensity = 3;
        else if (dayData.pnl < -50) intensity = 2;
        else intensity = 1;
      } else {
        color = 'neutral';
        intensity = 1;
      }
    }

    result.push({
      date,
      dateKey,
      pnl: dayData.pnl,
      tradeCount: dayData.tradeCount,
      trades: dayData.trades,
      color,
      intensity,
    });
  }

  return result;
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
    const rawExit = trade.exit_timestamp?.toDate?.() || (trade.exit_timestamp ? new Date(trade.exit_timestamp) : null);
    const rawEntry = trade.entry_timestamp?.toDate?.() || (trade.entry_timestamp ? new Date(trade.entry_timestamp) : null);
    const exitDate = (rawExit && !isNaN(rawExit)) ? rawExit : rawEntry;
    if (!exitDate || isNaN(exitDate)) return;
    const dayIndex = exitDate.getDay();
    const hourIndex = exitDate.getHours();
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
 * Calculate Maximum Drawdown (absolute currency value)
 * @param {Array} trades - Array of trade objects
 * @returns {number} Maximum drawdown amount (positive number representing the drop)
 */
export function calculateMaxDrawdown(trades) {
  const closedTrades = trades.filter((t) => (t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED'));

  if (closedTrades.length === 0) return 0;

  // Sort by exit time
  const sortedTrades = [...closedTrades].sort((a, b) => {
    const rawA = a.exit_timestamp?.toDate?.() || (a.exit_timestamp ? new Date(a.exit_timestamp) : null);
    const rawB = b.exit_timestamp?.toDate?.() || (b.exit_timestamp ? new Date(b.exit_timestamp) : null);
    const timeA = (rawA && !isNaN(rawA)) ? rawA : (a.entry_timestamp?.toDate?.() || new Date(a.entry_timestamp));
    const timeB = (rawB && !isNaN(rawB)) ? rawB : (b.entry_timestamp?.toDate?.() || new Date(b.entry_timestamp));
    return timeA - timeB;
  });

  let currentPnL = 0;
  let peak = 0;
  let maxDrawdown = 0;

  sortedTrades.forEach(trade => {
    currentPnL += getTradePnL(trade);

    if (currentPnL > peak) {
      peak = currentPnL;
    }

    const drawdown = peak - currentPnL;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }
  });

  return maxDrawdown;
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
      const rawExit = trade.exit_timestamp?.toDate?.() || (trade.exit_timestamp ? new Date(trade.exit_timestamp) : null);
      const rawEntry = trade.entry_timestamp?.toDate?.() || (trade.entry_timestamp ? new Date(trade.entry_timestamp) : null);
      const exitDate = (rawExit && !isNaN(rawExit)) ? rawExit : rawEntry;
      if (!exitDate || isNaN(exitDate)) return;
      const dateKey = exitDate.toISOString().split('T')[0];
      dailyMap[dateKey] = (dailyMap[dateKey] || 0) + getTradePnL(trade);
    }
  });
  return dailyMap;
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
 * Calculate a proprietary Discipline Score for a trade
 * Compares actual exit prices to intended Take Profit/Stop Loss levels.
 * @param {Object} trade - Trade object
 * @returns {number|null} Score from 0-100, or null if plan data missing
 */
export function calculateDisciplineScore(trade) {
  let { entry_price, exit_price, take_profit, stop_loss, entry_side, r_multiple, pnl } = trade;
  
  // OPTION 2: REVERSE ENGINEERING & BENCHMARKING
  // 1. Infer Stop Loss from R-Multiple if missing
  if (!stop_loss && r_multiple && pnl) {
    const plannedRisk = Math.abs(pnl / r_multiple);
    const isLong = entry_side?.toLowerCase() === 'buy' || entry_side?.toLowerCase() === 'long';
    stop_loss = isLong ? (entry_price - plannedRisk) : (entry_price + plannedRisk);
  }

  // 2. Infer Take Profit using a 2:1 RR Benchmark if missing
  if (!take_profit && stop_loss && entry_price) {
    const plannedRisk = Math.abs(entry_price - stop_loss);
    const isLong = entry_side?.toLowerCase() === 'buy' || entry_side?.toLowerCase() === 'long';
    // Assume a standard 2:1 Reward-to-Risk ratio for the "Plan"
    const plannedReward = plannedRisk * 2;
    take_profit = isLong ? (entry_price + plannedReward) : (entry_price - plannedReward);
  }

  // If we still don't have enough data to form a plan, we can't score
  if (!stop_loss || !take_profit || !exit_price || !entry_price) return null;

  const isLong = entry_side?.toLowerCase() === 'buy' || entry_side?.toLowerCase() === 'long';
  const plannedRisk = Math.abs(entry_price - stop_loss);
  const plannedReward = Math.abs(take_profit - entry_price);
  
  if (plannedRisk === 0 || plannedReward === 0) return null;

  const actualPnL = isLong ? (exit_price - entry_price) : (entry_price - exit_price);
  
  if (actualPnL >= 0) {
    // WINNING TRADE
    const ratio = actualPnL / plannedReward;
    
    // If we hit or exceeded the 2R target, perfect score (100)
    if (ratio >= 0.95) return 100; 
    
    // Penalize "fearful" early exits (capturing less than the 2R benchmark)
    return Math.max(0, Math.min(100, Math.round(ratio * 100)));
  } else {
    // LOSING TRADE
    const actualRisk = Math.abs(actualPnL);
    
    // If we exited at or before our planned stop, perfect discipline (100)
    if (actualRisk <= plannedRisk * 1.05) { // 5% buffer for slippage
      return 100;
    } else {
      // If we moved our stop loss (lost more than planned), heavy penalty
      const riskRatio = actualRisk / plannedRisk;
      return Math.max(0, Math.round(100 / riskRatio));
    }
  }
}

/**
 * Calculate the history of streaks for charting
 * @param {Array} trades - Array of trade objects
 * @returns {Array} Array of { date, count } where count is positive for wins, negative for losses
 */
export function calculateStreakHistory(trades) {
  const closedTrades = trades
    .filter((t) => t.status === 'CLOSED' || t.status === 'PARTIAL_CLOSED')
    .sort((a, b) => {
      const rawA = a.exit_timestamp?.toDate?.() || (a.exit_timestamp ? new Date(a.exit_timestamp) : null);
      const rawB = b.exit_timestamp?.toDate?.() || (b.exit_timestamp ? new Date(b.exit_timestamp) : null);
      const dateA = (rawA && !isNaN(rawA)) ? rawA : (a.entry_timestamp?.toDate?.() || new Date(a.entry_timestamp));
      const dateB = (rawB && !isNaN(rawB)) ? rawB : (b.entry_timestamp?.toDate?.() || new Date(b.entry_timestamp));
      return dateA - dateB;
    });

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

    const rawExit = trade.exit_timestamp?.toDate?.() || (trade.exit_timestamp ? new Date(trade.exit_timestamp) : null);
    const date = (rawExit && !isNaN(rawExit)) ? rawExit : (trade.entry_timestamp?.toDate?.() || new Date(trade.entry_timestamp));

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
    .sort((a, b) => {
      const rawA = a.exit_timestamp?.toDate?.() || (a.exit_timestamp ? new Date(a.exit_timestamp) : null);
      const rawB = b.exit_timestamp?.toDate?.() || (b.exit_timestamp ? new Date(b.exit_timestamp) : null);
      const dateA = (rawA && !isNaN(rawA)) ? rawA : (a.entry_timestamp?.toDate?.() || new Date(a.entry_timestamp));
      const dateB = (rawB && !isNaN(rawB)) ? rawB : (b.entry_timestamp?.toDate?.() || new Date(b.entry_timestamp));
      return dateA - dateB;
    });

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
