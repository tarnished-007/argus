# Argus

Private competitor-ad research tool built by Sohaib for his Oh My Block creative strategist work. Tagline: "A hundred eyes on every ad". Live at https://argus.sohaib.studio (password login). Sohaib names his tools after Greek mythology (Momus, Nyx, Morpheus, Phanes); Argus is the hundred-eyed watcher.

## Hard rules (from Sohaib, do not break)
- NEVER use a Claude/Anthropic API key, and never suggest buying the API. Every AI feature is a "Copy prompt for Claude" button that copies a ready prompt for Sohaib to paste into his own Claude app, with an optional box to paste the answer back. Prompt builders live in `src/lib/prompts.ts`.
- Never print, log, commit or paste secret values (passwords, tokens). Sohaib types secrets himself, into Vercel or a masked PowerShell prompt.
- No em dashes in UI copy or messages. Plain, casual wording.
- The app is called Argus, never AdRadar / ad-radar (old name). Use Argus in all new code, copy and names.
- Never show the name "OPSIS Motion" anywhere; the client (Jules) uses this app.
- Sohaib adds competitors himself. Ads Finder is his main need right now; ROAS Calculator, Swipe File and Hook & Brief Lab can wait.
- Keep NYX branding (see below). Copy only NYX's look, not its screens.
- Don't change DNS (Cloudflare) yourself.

## Stack
- Next.js 15 App Router + TypeScript + Tailwind v4, server actions, recharts, lucide-react.
- Database: Turso (libsql). Local dev uses `file:argus.db` when TURSO_* are empty.
- Hosting: Vercel project `tarnished2/argus` (Hobby plan). GitHub repo `tarnished-007/argus` (public; renamed from ad-radar Dec 4 2026, old links redirect), branch `main`. Vercel is NOT connected to GitHub, so pushing does not deploy; deploy with the CLI.
- Domain: Cloudflare DNS, CNAME `argus` -> `cname.vercel-dns.com` (DNS only). Old Vercel URL ad-radar-amber.vercel.app is still attached and works (left from the old name).
- Crons (vercel.json): `/api/cron` 05:00 UTC daily, `/api/cron?collect=1` 05:30 UTC (collects finished Apify runs).

## Env vars (names only; values live in Vercel)
APP_PASSWORD (admin), VIEWER_PASSWORD (read-only client login, optional), CRON_SECRET, TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, META_APP_ID, META_APP_SECRET, META_ACCESS_TOKEN (not set: Meta showed "Feature unavailable" for the app; only adds EU/UK reach, US ads come from Apify. NYX reminder Dec 8 2026 to decide on it), APIFY_TOKEN (optional now: shows up as the first Apify account), optional APIFY_ACTOR, META_GRAPH_VERSION. APIFY_API_BASE is for local tests only (points Argus at a fake Apify); never set it in Vercel.
Vercel shows "Needs Attention" on the two TURSO_* vars (added by the Turso integration): "looks like a secret, but its value is visible... rotate and save as a secret". The app works. The URL isn't really a secret; the auth token is. Low risk because only Sohaib can open the Vercel project. Sohaib decided Dec 4 2026 to leave it as it is; don't bring it up again.

## Deploy (on Sohaib's PC)
```
cd $HOME\Documents\argus      # or wherever this repo is cloned, e.g. I:\wokflows\Argus
git pull origin main
vercel --prod
```
First time in a fresh clone: `vercel link --yes --project argus --scope tarnished2`.
Local dev: `npm install`, `npm run dev`. Always `npm run build` before deploying (lint errors fail the build).

## Data sources and costs
- Apify actor `curious_coder~facebook-ads-library-scraper` (`src/lib/apify.ts`): all countries incl. US, videos, version count (collation_count). About $0.75 per 1,000 ads. Free plan = $5 credit per month, resets monthly; runs just pause when it is used up (no card on file). Each competitor refresh pulls up to 150 ads per Ad Library URL (per page ID x country).
- Several Apify accounts (Dec 12 2026, `src/lib/apifyKeys.ts`): keys pasted in Settings > Apify accounts (table `apify_keys`, admin only, token never sent to the browser). Each run uses the first account with credit (credit re-read from `/users/me/limits` at most every 30 min); on a 402 / "usage limit" refusal the account is parked until its monthly reset and the next one is tried; 401 = marked "Key not working". Run refs are stored as `<accountId>:<runId>` so the collect step reads results with the same account (old plain run ids = the Vercel key). A run that stops half way keeps the ads it found.
- Competitor auto-refresh is set in Settings (setting `refresh_days`, default 7 = weekly) to stay inside the free $5. Store Spy (Shopify products.json) is free and refreshes daily.
- Meta Ad Library API (`src/lib/meta.ts`): free, EU/UK ads only, adds EU reach. Needs META_ACCESS_TOKEN; Settings has a button to extend it to a long-lived token.
- Turso, Vercel Hobby and Cloudflare are free and well inside limits. Vercel Hobby is officially non-commercial; Pro is $20/month if that ever matters.

## Roles
One password box on /login; the password decides the role (`src/lib/auth.ts`, `src/lib/role.ts`, `src/middleware.ts`):
- APP_PASSWORD = admin, can do everything.
- VIEWER_PASSWORD = view only: no Settings page, no add/edit/delete/refresh, no swipe-file saves, no live Ad Library search (admin only since Dec 12 2026, it spends Apify credit), no Client visits page. Every mutating server action calls `requireAdmin()`.
Status: DONE (confirmed by Sohaib Dec 4 2026). Jules's password opens view-only, Sohaib's opens admin.

## Features (sidebar)
- Dashboard: what's winning, setup checklist (admin only), charts.
- Ads Finder (`/ads`): watchlist ads + live Ad Library search, winning score 0-100 (`src/lib/score.ts`: days running capped at 60, versions, still active, reach). Status: Winner / Scaling / Testing / Steady / Ended.
- Competitors (`/brands`): add, Edit (all fields; Page ID field accepts a pasted Ad Library link), Refresh, Remove.
- Activity Feed (`/activity`): new ads, stopped ads, product launches, price changes, grouped by day, filters, compare table.
- Native Ads (`/native`): ads whose landing page is an advertorial/listicle/quiz/blog (`src/lib/landing.ts`).
- Store Spy (`/stores`): Shopify catalogue, prices, discounts, launches, price history.
- Swipe File (`/swipe`), Ad detail (`/ads/[id]`) with Copy prompt for Claude + paste-back breakdown.
- Hook & Brief Lab (`/tools/hooks`): builds hook/brief prompts from saved ads.
- ROAS Calculator (`/tools/roas`).
- Client visits (`/visits`, admin only): bell with a red dot in the sidebar. `VisitBeacon` posts each page the VIEW-ONLY login opens to `/api/visit` (admin never recorded); page opens within 3 hours = one visit (table `visits`, device from user agent, city from Vercel geo headers, kept 180 days). Opening /visits clears the dot. In-app only, no email (Sohaib's choice Dec 12 2026).
- Claude connector (MCP, Dec 12 2026): `/api/mcp` (stateless Streamable HTTP, JSON replies), tools in `src/lib/mcp/tools.ts`. Add `https://argus.sohaib.studio/api/mcp` in Claude > Settings > Connectors > Add custom connector. Sign-in = OAuth 2.1 with DCR + PKCE (`src/lib/oauth.ts`, consent page `/oauth/authorize`, only the ADMIN password approves; redirects allowed only to claude.ai/claude.com or loopback). Discovery docs via rewrites in `next.config.ts`. Tokens hashed in `oauth_tokens` (access 1 h, refresh 90 days, rotated). Settings > Claude connector shows the link and a Disconnect Claude button. Reads + save_to_swipe_file + save_ad_breakdown run freely; refresh_competitor and live_search return a cost estimate and only run with `confirmed: true` after Sohaib says yes in chat.
- Settings: connections, Apify accounts, Claude connector, competitor auto-refresh, background image (upload/URL/default/none, darken, blur), brand profile (added to every Claude prompt).

## Branding (NYX)
Dark glass UI. Tokens in `src/app/globals.css`: canvas #070706, fg #f0f0ec, sub #cacac4, muted #9c9c96, lime #d6ff41, lime-ink #0a0a08, hot #ff9a3d. Utilities: glass, card, btn-primary/btn-brand (lime gradient), btn-ghost, input, chip, tab-on/tab-off, accent-lime (text on lime must use lime-ink, never white). Floating glass sidebar. Icon: many-eyed Argus mark, lime on a warm dark rounded tile, no ring (`src/app/icon.svg`, `public/argus-mark.svg`). App name constant in `src/lib/brand.ts`.

## Open items
- META_ACCESS_TOKEN: Sohaib decides after his NYX reminder on Dec 8 2026 (get it, or drop it for good).
- Optional ideas from the TrendTrack comparison (not requested yet): landing page gallery, video transcript search, competitor email library, TikTok/Google ads (Sohaib said skip for now).
