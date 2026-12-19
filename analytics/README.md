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

## One-time setup (dashboard only, about 15 minutes)

Don't use "Connect to Git" on the Worker page: the GitHub Action below deploys it.

1. Cloudflare dashboard → Storage & Databases → D1 → Create database named `analytics`. Copy its database ID into `wrangler.jsonc`.
2. Copy your Account ID (account home page, right side).
3. My Profile → API Tokens → Create Token → "Edit Cloudflare Workers" template, and add the permission Account → D1 → Edit. Copy the token.
4. GitHub repo → Settings → Secrets and variables → Actions → add `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `SALT_SECRET` (any long random string, at least 32 characters).
5. Merge to `main`. The Action creates the table, deploys the Worker and sets the salt. If Cloudflare asks you to choose a workers.dev subdomain first, pick one and re-run the workflow.
6. Put the Worker's address (`https://portfolio-analytics.<subdomain>.workers.dev`) in `E` at the top of `/a.js`, and bump `?v=` on the script tags.
7. Zero Trust → (choose a team name, Free plan) → Access → Applications → Add → Self-hosted. Domain: `portfolio-analytics.<subdomain>.workers.dev`, path `dash`. Policy: Allow, Include → Emails → your email. Protect only `/dash`, not the whole Worker, or the beacon gets blocked.
8. Copy the application's AUD tag and your team domain (`<team>.cloudflareaccess.com`) into `ACCESS_AUD` and `ACCESS_TEAM_DOMAIN` in `wrangler.jsonc`, add your email as an `OWNER_EMAIL` repository secret (kept out of the public repo), then merge again.

The dashboard is at `/dash` (`?range=7`, `30` or `90`). Without a valid Access sign-in for `OWNER_EMAIL` it returns 403, even if Access is misconfigured.

## Development

```
npm test          # Vitest in the Workers runtime, with a local D1
npm run typecheck
npm run dev       # local Worker at http://localhost:8787
```

Events older than about 13 months are deleted daily by a cron trigger.
