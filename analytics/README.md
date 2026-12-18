# Portfolio analytics

A private analytics dashboard for jiangalan21.github.io. It runs on a Cloudflare Worker with a D1 database on the free plan, sets no cookies and stores no raw IPs.

```
page (a.js, ~1 KB) ──sendBeacon──▶ Worker  POST /e ──▶ D1 (events)
<noscript> pixel  ──────────────▶ Worker  GET /p.gif     │
you (Cloudflare Access) ────────▶ Worker  GET /dash ◀────┘  HTML + SVG, no client JS
```

## What gets counted

- **Every page.** Each pageview stores its path (query strings removed), so the dashboard splits views, visitors and time on page by page. Pages that load `/a.js`: `/`, `/projects.html`, `/projects/one-4-one.html`, `/404.html`. Add `<script defer src="/a.js?v=1"></script>` to any new page.
- **Only pages someone actually saw.** Background and prerendered tabs never send anything.
- **Time on page** is visible time only, sent each time the tab is hidden or closed.
- **Custom events:** add `data-track="name"` to a link, or call `window.aj.track('name', { any: 'props' })`. The home page already tracks `resume_open`, `contact_email`, `linkedin_open` and `github_open`.
- **Unique visitors** are counted per day using `SHA-256(secret salt + date + IP + user agent)`. The hash changes daily, so nobody can be followed across days.

## Bots

Bot hits are saved with `is_bot = 1` and a reason, and every KPI leaves them out. The dashboard shows how many were caught and why.

| Reason | Check |
| --- | --- |
| Crawler or script | User agent matches known crawlers, AI scrapers, link previewers, headless browsers or HTTP libraries |
| No browser signature | Missing or very short user agent |
| Automated browser | `navigator.webdriver` is true |
| Not sent from the site | The beacon's `Origin` (or the pixel's `Referer`) isn't `https://jiangalan21.github.io` |
| Cloud server network | The request comes from a cloud or hosting provider's network (AWS, GCP, Azure, DigitalOcean, Hetzner...) |
| Left in under 1s | Left within a second with no scroll, click or key press. Cleared if they come back and stay |

Floods of more than 30 events a minute from one visitor are dropped entirely. `robots.txt` at the site root asks AI and SEO scrapers to stay away; it is only a request, which is why the filtering above exists.

## Your own visits

Open the site once with `?notrack` (for example `https://jiangalan21.github.io/?notrack`) on each browser you use. That browser stops being counted until you visit with `?track`. Browsers with Global Privacy Control on are never counted.

## One-time setup (about 10 minutes)

1. Create a free account at dash.cloudflare.com.
2. In this folder: `npm ci`, `npx wrangler login`, then `npx wrangler d1 create analytics`. Put the printed `database_id` into `wrangler.jsonc`.
3. `npx wrangler secret put SALT_SECRET` and paste a long random string (for example from `openssl rand -hex 32`).
4. `npm run deploy`. Note the address it prints, like `https://portfolio-analytics.<you>.workers.dev`.
5. Put that address in `E` at the top of `/a.js`, and bump `?v=` on the script tags.
6. Cloudflare dashboard → Zero Trust → Access → Applications → Add a self-hosted app for `portfolio-analytics.<you>.workers.dev/dash`, with a policy that allows only your email. Copy the app's **AUD tag**.
7. In `wrangler.jsonc` set `ACCESS_TEAM_DOMAIN` (like `<team>.cloudflareaccess.com`), `ACCESS_AUD` and `OWNER_EMAIL`, then deploy again.
8. For automatic deploys from GitHub: create an API token with the "Edit Cloudflare Workers" template plus D1 edit, then add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. After that, every push to `main` that touches `analytics/` tests and deploys.

The dashboard is at `/dash` (`?range=7`, `30` or `90`). Without a valid Access sign-in for `OWNER_EMAIL` it returns 403, even if Access is misconfigured.

## Development

```
npm test          # Vitest in the Workers runtime, with a local D1
npm run typecheck
npm run dev       # local Worker at http://localhost:8787
```

Events older than about 13 months are deleted daily by a cron trigger.
