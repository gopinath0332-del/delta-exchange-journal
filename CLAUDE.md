# CLAUDE.md

@AGENTS.md

## Claude Code specifics

- Start the dev server with the `dev` entry in `.claude/launch.json` (preview tools), not a
  background `npm run dev`. Open `/delta-exchange-journal/#/dashboard`.
- `.claude/settings.json` pre-approves the read-only and check commands (`npm test`,
  `npm run build`, git reads). It denies reading `.env`.
