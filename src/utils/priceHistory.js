// Public market data from Delta Exchange India: no key needed, and browsers may call it
const API = 'https://api.india.delta.exchange/v2';

async function get(path, signal) {
  const response = await fetch(`${API}${path}`, { signal });
  if (!response.ok) throw new Error(`Delta API answered ${response.status}`);
  return (await response.json()).result;
}

/** Candles between two times in ms, oldest first; `time` is the candle's open in seconds. */
export async function fetchCandles(symbol, { start, end, resolution }, signal) {
  const query = new URLSearchParams({
    symbol,
    resolution,
    start: Math.floor(start / 1000),
    end: Math.floor(end / 1000),
  });
  const candles = await get(`/history/candles?${query}`, signal);
  return candles.sort((a, b) => a.time - b.time);
}

/** Coins per contract. Trades store order_size in contracts. */
export async function fetchContractValue(symbol, signal) {
  const value = Number((await get(`/products/${encodeURIComponent(symbol)}`, signal)).contract_value);
  if (!(value > 0)) throw new Error(`No contract value for ${symbol}`);
  return value;
}
