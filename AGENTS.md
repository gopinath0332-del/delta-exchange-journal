# AGENTS.md — delta-exchange-journal

Guide for AI coding agents (Claude Code, Codex, Cursor, Copilot, …) and new contributors.
`CLAUDE.md` imports this file; keep project guidance here, in one place.

A single-page trading journal for Delta Exchange trades: Vue 3 + Vite, data in Firebase
Firestore (real-time `onSnapshot`), charts with Chart.js. There is no backend of our own;
the browser talks to Firestore directly, and to Delta's public API for trade replay prices.
It deploys to GitHub Pages (under `/delta-exchange-journal/`) and Vercel (at `/`); `vite.config.js` picks the `base` for each.

## Commands

| Task | Command | Notes |
|------|---------|-------|
| Install | `npm ci` | Node 20 in CI; Node 18+ locally |
| Dev server | `npm run dev` | http://localhost:5173/delta-exchange-journal/ (the Vite `base` path is part of the URL) |
| Unit tests | `npm test` | `node --test`: runs `tests/*.test.js`, no Vitest or Jest |
| Production build | `npm run build` | Output in `dist/` (gitignored) |
| Preview build | `npm run preview` | |

There is **no linter, formatter or type checker** configured. Before saying a change is done,
run `npm test` **and** `npm run build`. The build is the only check that catches broken
`.vue` templates or imports.

Single test file: `node --test tests/calculations.test.js`.

## Layout

```
src/
  main.js                 createApp + Pinia + router
  router.js               hash-history routes; every page is lazy-loaded
  App.vue                 side panel (Live/Paper, Trades/Options, strategy, pages, trade counter, $/₹, theme); top + bottom bar at ≤900px; <RouterView> in <KeepAlive>
  stores/
    journal.js            Pinia store: profileMode, activeCollection, strategy, the ONE trades subscription, loading/error
    filters.js            Pinia store: TradeList filters, synced with the URL query (?search=&status=&symbol=&from=&to=&sort=&order=)
  firebase/
    config.js             initializeApp from VITE_FIREBASE_* env vars
    constants.js          TRADE_COLLECTION = 'noStoplossTrades', OPTIONS_COLLECTION = 'options'
    tradeService.js       ALL trade Firestore reads and writes (subscribe*, get*, create/update/deleteTrade)
    settings.js           trade-counter docs in the `settings` collection
    collectionStore.js    legacy shim: do not use in new code (use the journal store)
  utils/
    calculations.js       pure trade math (PnL, fees, funding, equity, streaks, drawdown, Sharpe …); unit-tested
    formatters.js         display formatting (currency, prices, dates via Luxon, %, side)
    chartKit.js           Chart.js setup: useChart(), tooltip(), moneyAxis(), timeAxis(), barLabels()
    chartTheme.js         chart colours read from the CSS variables
    priceHistory.js       candles and contract values from Delta's public API, for TradeReplay.vue
    useMonthFilter.js     month picker state shared by the Overview cards
  components/             pages (Dashboard, Analytics, AllTrades, CalendarView) and charts/widgets
  assets/styles/index.css global design tokens + utility classes (imported in main.js)
tests/                    node:test unit tests for src/utils
docs/                     setup guide, feature notes, backlog (docs/FUTURE_IMPROVEMENTS.md, improvement.md)
```

Routes: `/dashboard` (default), `/analytics`, `/trades`, `/calendar`. To add a page, add a lazy
`() => import(...)` route in `src/router.js` and a `<RouterLink>` in `App.vue`.

## Architecture rules

- **Data flow:** `useJournalStore()` holds the only live subscription. `App.vue` starts it, and
  it restarts when `activeCollection` changes. Read `journal.trades` (already filtered by the
  Live/Paper `profileMode` and the picked `strategy`) rather than calling `subscribeToTrades` from a
  component. Figures that belong to the whole account, such as the trade counter, use
  `journal.accountTrades`. Strategies are read from the trades; never hard-code their names.
- **Firestore access goes through `src/firebase/*`.** Components never import `firebase/firestore`
  directly. Pass `journal.activeCollection` as the collection name; never hard-code `'noStoplossTrades'`.
- **Math goes in `src/utils/calculations.js`** as pure functions taking a trades array, with a test
  in `tests/`. Components only call it and format the result.
- **Component style:** Options-object components with a `setup()` function that returns bindings
  (that is what every component except the unused `HelloWorld.vue` does). Match it; don't
  introduce `<script setup>` or TypeScript piecemeal.
- **Styling:** plain CSS with the custom properties and utility classes in
  `src/assets/styles/index.css` (`.page`, `.panel`, `.btn`, `.segmented`, `.tabs`, `.table`, `.kv`,
  `.stat-grid`, `.profit`/`.loss`, spacing and font-size tokens). No Tailwind or CSS framework.
  Light/dark theming works through those variables. Panels are flat: never a box inside a box.
  Use `--color-primary` for fills and `--color-accent` for lines and text. Icons come from
  `AppIcon.vue`, dialogs from `AppModal.vue`.
- **Charts:** build them with `useChart(canvas, source, build)` from `chartKit.js`; it handles
  updates, theme and currency changes, and cleanup. Give the canvas a `.chart` box with a fixed height.
- **Trade rows** on the Trades page are virtually scrolled: `ROW_HEIGHT` and `PHONE_ROW_HEIGHT` in
  `TradeList.vue` must match the row heights in its CSS.
- **Bundle:** `vite.config.js` splits `charts`, `firebase` and `framework` chunks, and pages are
  lazy-loaded. Keep heavy imports (Chart.js and friends) inside chart components.

## Domain gotchas

- **Trade shape** (fields are snake_case): `symbol`, `strategy_name` (case-sensitive),
  `status` (`OPEN` | `PARTIAL_CLOSED` | `CLOSED`, uppercase), `mode` (`live`/`paper`, compared
  uppercased), `entry_side`/`exit_side`, `entry_price`, `exit_price`, `entry_timestamp`,
  `exit_timestamp`, `pnl`, `trading_fees`, `funding_charges`, `margin_used`, `leverage`,
  `order_size`, and an optional `events[]` with `{action, pnl, order_size}` for partial or
  milestone exits. Docs in the `options` collection are normalised in `tradeService.js`
  (`underlying` becomes `symbol`, `realized_pnl` becomes `pnl`).
- **Order size is in contracts**, not coins. Price PnL is `(exit - entry) * order_size * contract_value`;
  the contract value is not stored on the trade, so read it with `fetchContractValue(symbol)`.
- **PnL:** use `getTradeGrossPnL` / `getTradeNetPnL` / `getTradeRealizedPnL` /
  `getTradeUnrealizedPnL`, never `trade.pnl` directly. When `events` exist, they win over
  `trade.pnl`. Fees count as a cost whatever their stored sign; funding is signed cash flow.
  `tests/calculations.test.js` pins these rules, so extend it when you change them.
- **Timestamps** are Firestore `Timestamp` objects. Use `ts?.toDate?.() || new Date(ts)`, or the
  formatters in `formatters.js`, which already do.
- **Trade date:** every view groups, filters and orders trades by when they were closed
  (`exit_timestamp`, or `entry_timestamp` while there is none), through `getTradeDate`.
  Never bucket by one of the raw fields.
- **Timezone:** everything is IST, never the device's zone or UTC. Use `istParts`, `istDate`,
  `fromISTInput` and `IST_ZONE` from `calculations.js`; pass `timeZone: IST_ZONE` to
  `toLocaleDateString`. Never call `getMonth`/`getHours` or slice `toISOString()` on a trade date.
- **Open trades** have no meaningful realized `pnl`. Don't show it as realized.
- **Filters** live in the URL query via `stores/filters.js`. A filter value has to match an
  `<option>` exactly, or the `<select>` renders blank.

## Environment and secrets

- `.env` holds the `VITE_FIREBASE_*` keys (template in `.env.example`). It is gitignored:
  **never read it into output, print it or commit it.** CI injects the values from GitHub Secrets.
- Restart `npm run dev` after editing `.env`; Vite does not hot-reload env vars.
- The dev server and tests do not need Firestore for unit tests. The UI does need valid `.env`
  values to show data.
- **The app reads and writes the real Firestore project.** There is no emulator or staging DB.
  Do not create, edit or delete trades or `settings` docs while testing in the browser
  unless the user asks for it.

## Number formatting

Money in this app is **US dollars** (Delta Exchange PnL, fees and prices), shown with the `$`
symbol and **Indian digit grouping**: `$1,23,456.78`, with the sign before the symbol
(`-$52,302.00`, `+$1,250.00`). Always go through `src/utils/formatters.js`:

- `formatCurrency(v, '$', decimals = 2)` for amounts
- `formatPrice(v)` for entry, exit and stop prices (4 decimals below 10)
- `formatSignedCurrency(v, decimals = 2)` for values that always show `+`/`-`
- `formatCompactCurrency(v)` for tight spaces such as phone calendar cells (`+$402`, `-₹34K`, `+₹1.2L`)
- `formatAxisCurrency(v)` for Chart.js tick callbacks
- `groupIndian(v, decimals)` for a bare grouped number

Chart components set `Chart.defaults.locale = 'en-IN'`. Never use `en-US`, a bare
`toLocaleString()` or a template literal like `` `$${value}` `` for numbers. (The `en-US` date
labels for month names are fine.) `tests/formatters.test.js` pins these formats.

## Git and deploy

- Default branch: **`master`**. `.github/workflows/static.yml` builds and deploys GitHub Pages on
  push to `master`. (`deploy.yml` targets `main`, which does not exist; it is a known duplicate,
  see `improvement.md`.)
- Commits use Conventional Commit prefixes (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`).
- CI runs only `npm ci && npm run build`; tests are not run in CI yet, so run them locally.

## Shared backtest data (mandatory)

Market data for backtests is shared by all projects in `../backtest-data/`, next to this repo. Read `../backtest-data/README.md` before downloading or looking for price history. Save new downloads there with meaningful folder names and add a README row. Keep results, state and keys in this project, and never point a live bot at that folder.
