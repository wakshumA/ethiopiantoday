# Ethiopia Today

Ethiopian exchange-rate information and news site built with Next.js App Router, TypeScript, and Tailwind CSS.

## Features

- Official Ethiopian Birr rates with source and observation date.
- Reported parallel-market USD trends and movement history.
- NBE-published historical official rates.
- CBE remittance bonus guidance, with a reminder to confirm current terms with providers.
- USD/ETB currency calculator with official and reported parallel-rate options.
- Ethiopian news, economy pages, blog, responsive layout, and light/dark themes.

## Pages

- `/` Home dashboard and news.
- `/exchange-rates` Official rates, parallel USD trend, remittance guidance, and NBE history.
- `/calculator` USD/ETB calculator.
- `/economy` Economic indicators and articles.
- `/about` Project and exchange-rate reform information.
- `/blog` Published articles.

## Rate Data

- `GET /api/rates/official` uses Commercial Bank of Ethiopia rates when available and National Bank of Ethiopia rates as a fallback.
- `GET /api/rates/parallel` returns reported parallel-market rates from ethioblackmarket.com. These are third-party reports, not official or verified rates.
- `GET /api/rates/historical` returns the USD parallel-market trend. The upstream feed may pause or return null values; the app retains the last successful history and marks stale data in the API response.
- `GET /api/rates/history?code=USD&days=30` returns NBE-published historical official-rate data.

Parallel-market movement is shown for USD only because recent EUR and GBP source values have not been reliable. The remittance bonus range is illustrative; amounts, dates, and eligibility can vary by provider and campaign.

## Development

Requires Node.js 20.19.6 or a compatible supported Node 20 release.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. VS Code also provides the `Next.js: dev server` task.

## Validation

```bash
npm test
npm run lint
npx tsc --noEmit
```