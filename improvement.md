# Project Improvement Roadmap

## P0 - Core Functionality and Stability

- [ ] **Automated Financial Calculation Tests**
  - Add Vitest for PnL, fees, funding charges, partial exits, drawdown, win rate, streaks, and empty datasets.
  - Add tests for open, partial closed, and closed trades.
  - Test Firestore timestamp conversion and event PnL calculations.
- [ ] **CI Validation**
  - Add `test` and `lint` scripts to `package.json`.
  - Run tests and the production build in GitHub Actions before deployment.
  - Consolidate the `main` and `master` deployment workflows.
  - Remove duplicate workflows or ensure only one workflow deploys GitHub Pages.
- [ ] **Firebase Authentication**
  - Add Firebase Authentication for Google and email/password login.
  - Scope trades and settings to the signed-in user.
  - Add user profiles and personal preferences.
- [ ] **Firestore Security Rules**
  - Add and commit Firestore security rules.
  - Prevent unauthorized reads and writes.
  - Validate trade fields and required values at the database boundary.
  - Use per-user collection paths or enforce user IDs consistently.
- [ ] **Comprehensive Trade Validation**
  - Validate symbol, status, mode, entry price, exit price, margin, leverage, timestamps, PnL, and event sequences.
  - Prevent negative or invalid numeric values where they are not meaningful.
  - Replace native `alert()` and `confirm()` calls with reusable toast and confirmation components.
- [ ] **Backend Trade Processing**
  - Use Cloud Functions or transaction-based server logic for critical derived fields.
  - Do not trust client-written PnL, fees, or performance calculations.
  - Replace fragile frontend document merging with one consistent trade schema.
- [ ] **Loading and Error States**
  - Track loading, error, and empty states independently.
  - Return subscription and write errors to the UI instead of converting errors to empty arrays.
  - Add retry actions and clear offline/sync messaging.

## P1 - Data, Analytics, and Performance

- [ ] **Add Manual Trade Entry**
  - Create a form for manually adding trades.
  - Keep copy and edit flows consistent with the manual-entry flow.
  - Support bulk editing and duplicate-trade actions.
- [ ] **Normalize Trade Data**
  - Extract one document mapper and one normalized trade shape.
  - Centralize timestamp conversion and numeric coercion.
  - Use consistent status and mode values for trades and options.
  - Add JSDoc or migrate to TypeScript for trade, event, option, and settings types.
- [ ] **Financial Metric Correctness**
  - Clearly document the sign conventions for fees and funding charges.
  - Distinguish gross PnL, net PnL, realized PnL, and unrealized PnL.
  - Test partial-exit and multiple-event trades.
  - Reconcile event PnL, order size, partial quantities, and final trade PnL.
- [ ] **Equity Curve Enhancements**
  - Add account-equity and drawdown curves.
  - Add recovery factor and return metrics.
  - Add configurable time ranges: 7 days, 30 days, year to date, and all time.
- [ ] **Strategy Comparison**
  - Create a side-by-side strategy comparison view.
  - Compare profit factor, win rate, average R-multiple, drawdown, and expectancy.
- [ ] **Trade Distribution Analysis**
  - Add PnL by day of week and hour of day.
  - Identify statistically meaningful performance windows.
  - Display trade count alongside PnL and win rate.
- [x] **Production Bundle Optimization**
  - Lazy-load Analytics, CalendarView, and chart-heavy components.
  - Move Chart.js and chart plugins into separate chunks.
  - Configure manual chunks in `vite.config.js`.
  - Address the current 500 KB bundle warning.
- [ ] **Caching and Offline Support**
  - Replace or supplement local storage caching with IndexedDB.
  - Cache recent trades and invalidate cache on real-time updates.
  - Add a real-time sync indicator.
  - Consider PWA/offline support and a service worker.
- [ ] **Data Pagination**
  - Replace loading the complete collection for every view with pagination or bounded queries.
  - Preserve virtual scrolling for filtered large datasets.
  - Avoid unnecessary Firestore reads as the trade count grows.

## P1 - State and Navigation

- [x] **Add Vue Router**
  - Create routes for Dashboard, Analytics, All Trades, and Calendar View.
  - Support browser history and direct links.
- [x] **Add Pinia**
  - Move shared profile, collection, filter, loading, and error state into Pinia stores.
  - Preserve filters when navigating between views.
  - Store shareable filter state in URL query parameters.
- [ ] **Persist User Preferences**
  - Store theme, profile, active collection, dashboard layout, and filter preferences.
  - Recover gracefully from invalid or outdated local storage values.

## P2 - UI and UX

- [ ] **Mobile Trade Cards**
  - Replace or supplement the wide table with card rows below tablet widths.
  - Keep edit, copy, detail, and status actions accessible.
- [ ] **Responsive Charts**
  - Optimize charts for mobile screens.
  - Add readable chart summaries as text alternatives.
- [ ] **Interactive Trade Timeline**
  - Show entry, partial exits, milestone exits, re-entries, and final exit on a timeline.
- [ ] **Enhanced Trade Details**
  - Add entry and exit chart screenshots.
  - Add rich notes and trade-review prompts.
  - Add custom tags such as revenge trade, FOMO, patience, and rule violation.
- [ ] **Theme and Accessibility**
  - Preserve dark/light theme support.
  - Add high-contrast mode and optional font-size controls.
  - Improve focus states, ARIA labels, keyboard controls, and color contrast.
  - Support Escape for dialogs and focus trapping inside modals.
- [ ] **Keyboard Shortcuts**
  - Add search shortcut, filter shortcuts, arrow-key trade navigation, and a shortcut help dialog.
- [ ] **Customizable Dashboard**
  - Add drag-and-drop widgets.
  - Save multiple dashboard layouts.
  - Allow widgets to be hidden or rearranged.

## P2 - Reporting and Data Management

- [ ] **CSV and Excel Export**
  - Export filtered trades and analytics.
  - Add consistent date, currency, PnL, fees, and event fields.
- [ ] **PDF Reporting**
  - Generate performance summaries and trade reports.
  - Include account metrics, charts, strategy comparison, and selected date range.
- [ ] **Import and Backup**
  - Add CSV import with validation and preview.
  - Support backup, restore, and data migration exports.
  - Add archive functionality for old trades.
- [ ] **Undo and Redo**
  - Support undo for trade updates and deletes.
  - Use a reversible edit history for accidental changes.
- [ ] **Portfolio and Account Support**
  - Support multiple portfolios or accounts.
  - Keep live/paper modes separate from account data.
  - Track exposure and account-level performance.

## P3 - Trading Insights and Integrations

- [ ] **Risk Management Tools**
  - Add position-sizing and risk/reward calculators.
  - Track portfolio exposure and symbol correlation.
  - Add a Kelly Criterion or configurable risk-budget calculator.
- [ ] **Trade Psychology**
  - Add mood/emotion fields.
  - Add pre/post-trade checklists.
  - Track rule violations and lessons learned.
- [ ] **Goals and Alerts**
  - Set monthly/yearly profit goals.
  - Alert at daily loss limits or win-rate thresholds.
  - Add milestone celebrations and recurring performance summaries.
- [ ] **Exchange Integrations**
  - Import trades automatically from Delta Exchange and other exchanges.
  - Add webhook support for external trade systems.
  - Integrate TradingView or tax/reporting software.
- [ ] **Notifications**
  - Add browser push notifications.
  - Add daily/weekly email summaries.
  - Add optional Slack or Discord alerts.
- [ ] **Strategy Backtesting**
  - Add visual backtest results and strategy variations.
  - Add what-if analysis and Monte Carlo simulations.
- [ ] **Public Reports**
  - Allow read-only public dashboard links.
  - Provide shareable screenshots and performance summaries.

## Recommended Next Sprint

1. Add unit tests for financial calculations.
2. Add a test and build gate to GitHub Actions.
3. Consolidate deployment workflows.
4. Add Firebase Authentication and Firestore rules.
5. Centralize loading, error, and subscription handling.
6. Normalize the trade and options data shapes.
7. Lazy-load chart-heavy components and split the bundle.
8. Add CSV export only after calculation correctness is covered.
