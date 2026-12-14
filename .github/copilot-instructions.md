# Project Instructions

## Project

Ethiopia Today is a Next.js App Router application using TypeScript and Tailwind CSS. Its main functions are Ethiopian exchange rates, rate history, a USD/ETB calculator, economy pages, and news.

## Key Routes

- `/` Home dashboard and news.
- `/exchange-rates` Official rates, reported parallel USD trend, remittance guidance, and NBE history.
- `/calculator` USD/ETB calculator.
- `/economy` Economic indicators and articles.
- `/about` About and exchange-rate reform information.
- `/blog` Published articles.

## Rate Data Requirements

- Prefer configured source data and preserve its observation date and source attribution.
- Official rates use CBE first and NBE as fallback.
- Parallel-market values are third-party reports, not official rates. Keep the movement chart USD-only unless reliable EUR/GBP data becomes available.
- Never invent or silently estimate exchange rates. If refreshing fails, preserve the last successful values and expose their stale status in the API.
- Remittance bonus amounts are examples only; remind users to confirm current provider terms.

## Development Commands

- Start: `npm run dev`
- Tests: `npm test`
- Lint: `npm run lint`
- Type-check: `npx tsc --noEmit`

The VS Code development task is `Next.js: dev server` in `.vscode/tasks.json`.

Follow the repository's existing component, styling, and API conventions. Keep changes scoped, preserve source dates and user-visible accessibility, and validate touched routes after changes.
