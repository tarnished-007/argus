# Ad Radar

Private competitor-ad research and creative tool.

## Tools
- **Dashboard**: top ads to learn from, ads rising fast, volume by competitor, format mix.
- **Ads Finder**: search the Meta Ad Library (any country) and filter every collected ad. Each ad gets a **winning score** (0-100) from days running, number of versions, still active, and EU reach.
- **Competitors**: watchlist. Refresh pulls every live ad; a daily job keeps it current and notes new and switched-off ads.
- **Native Ads**: ads that send traffic to advertorials, listicles, quizzes and blog posts.
- **Store Spy**: any Shopify competitor's catalogue, prices, discounts, launches and price changes.
- **Swipe File**: saved ads in boards with notes and a Claude breakdown (hook, angle, format, audience, structure, how we could use it).
- **Hook & Brief Lab**: hooks and ready-to-shoot briefs from your swipe file.
- **ROAS Calculator**: break-even ROAS and CPA, target ROAS, profit ladder.

## Data sources
| Source | Covers | Key |
|---|---|---|
| Meta Ad Library API (official, free) | Ads shown in the EU/UK, with EU reach | `META_APP_ID`, `META_APP_SECRET`, `META_ACCESS_TOKEN` |
| Apify Ad Library scraper | All countries incl. US, video/image, versions | `APIFY_TOKEN` |
| Shopify `/products.json` | Competitor catalogues | none |
| Claude API | Breakdowns, hooks, briefs | `ANTHROPIC_API_KEY` |

## Run locally
```
npm install
cp .env.example .env.local   # fill in keys
npm run dev
```

## Deploy (Vercel)
1. Import this repo in Vercel.
2. Storage → add **Turso** (free) so `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set.
3. Add the other variables from `.env.example` (at least `APP_PASSWORD`).
4. Deploy. The daily refresh runs from `vercel.json`.
