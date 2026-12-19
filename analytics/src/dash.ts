// Private dashboard: SQL aggregates rendered as one server-side HTML page with inline SVG. No client JS.
import type { Env } from "./index";

export const RANGES = [7, 30, 90] as const;
const DAY = 86_400_000;

type Totals = { pageviews: number; visitors: number; avg_ms: number | null; bounce: number | null };
type Row = { label: string | null; n: number };
type PageRow = { path: string; pv: number; uv: number; avg_ms: number | null };
type DayRow = { day: string; pv: number; uv: number };

export type DashData = {
  range: number;
  since: number;
  totals: Totals;
  previous: Totals;
  daily: DayRow[];
  pages: PageRow[];
  referrers: Row[];
  countries: Row[];
  devices: Row[];
  browsers: Row[];
  events: Row[];
  bots: Row[];
};

const HUMAN_PV = "type = 'pv' AND is_bot = 0";

async function totals(env: Env, from: number, to: number): Promise<Totals> {
  const t = await env.DB.prepare(
    `SELECT COUNT(*) AS pageviews, COUNT(DISTINCT visitor) AS visitors, AVG(duration_ms) AS avg_ms
     FROM events WHERE ${HUMAN_PV} AND ts >= ? AND ts < ?`,
  )
    .bind(from, to)
    .first<Omit<Totals, "bounce">>();
  // Bounce rate: share of visitors (per day) who saw only one page.
  const b = await env.DB.prepare(
    `SELECT AVG(CASE WHEN n = 1 THEN 1.0 ELSE 0 END) AS bounce FROM
       (SELECT visitor, COUNT(*) AS n FROM events WHERE ${HUMAN_PV} AND ts >= ? AND ts < ? GROUP BY visitor)`,
  )
    .bind(from, to)
    .first<{ bounce: number | null }>();
  return { pageviews: t?.pageviews ?? 0, visitors: t?.visitors ?? 0, avg_ms: t?.avg_ms ?? null, bounce: b?.bounce ?? null };
}

async function top(env: Env, column: string, since: number, where = HUMAN_PV, limit = 8): Promise<Row[]> {
  const { results } = await env.DB.prepare(
    `SELECT ${column} AS label, COUNT(*) AS n FROM events WHERE ${where} AND ts >= ?
     GROUP BY label ORDER BY n DESC LIMIT ${limit}`,
  )
    .bind(since)
    .all<Row>();
  return results;
}

export async function loadDash(env: Env, range: number, now = Date.now()): Promise<DashData> {
  const today = Math.floor(now / DAY) * DAY;
  const since = today - (range - 1) * DAY;
  const [current, previous, dailyRows, pages, referrers, countries, devices, browsers, events, bots] = await Promise.all([
    totals(env, since, now + 1),
    totals(env, since - range * DAY, since),
    env.DB.prepare(
      `SELECT day, COUNT(*) AS pv, COUNT(DISTINCT visitor) AS uv FROM events
       WHERE ${HUMAN_PV} AND ts >= ? GROUP BY day ORDER BY day`,
    )
      .bind(since)
      .all<DayRow>(),
    env.DB.prepare(
      `SELECT path, COUNT(*) AS pv, COUNT(DISTINCT visitor) AS uv, AVG(duration_ms) AS avg_ms FROM events
       WHERE ${HUMAN_PV} AND ts >= ? GROUP BY path ORDER BY pv DESC LIMIT 20`,
    )
      .bind(since)
      .all<PageRow>(),
    top(env, "COALESCE(referrer, 'Direct')", since),
    top(env, "COALESCE(country, '??')", since),
    top(env, "device", since),
    top(env, "browser", since),
    top(env, "name", since, "type = 'ev' AND is_bot = 0", 12),
    top(env, "bot_reason", since, "is_bot = 1"),
  ]);

  // Every day in the range gets a point, including days with no visits.
  const byDay = new Map(dailyRows.results.map((r) => [r.day, r]));
  const daily: DayRow[] = [];
  for (let t = since; t <= today; t += DAY) {
    const d = new Date(t).toISOString().slice(0, 10);
    daily.push(byDay.get(d) ?? { day: d, pv: 0, uv: 0 });
  }
  return {
    range, since, totals: current, previous, daily,
    pages: pages.results, referrers, countries, devices, browsers, events, bots,
  };
}

// ---------- rendering ----------

export const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const fmtInt = (n: number) => n.toLocaleString("en-US");
const fmtDur = (ms: number | null) => {
  if (ms == null) return "–";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};
const fmtPct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);

function delta(cur: number | null, prev: number | null, lowerIsBetter = false): string {
  if (cur == null || prev == null || prev === 0) return `<span class="delta">no prior data</span>`;
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct === 0) return `<span class="delta">same as previous period</span>`;
  const good = lowerIsBetter ? pct < 0 : pct > 0;
  return `<span class="delta ${good ? "up" : "down"}">${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% vs previous period</span>`;
}

function tile(label: string, value: string, d: string): string {
  return `<div class="tile"><div class="tile-label">${label}</div><div class="tile-value">${value}</div>${d}</div>`;
}

function chart(daily: DayRow[]): string {
  const W = 960, H = 220, L = 36, B = 24, T = 10, R = 8;
  const max = Math.max(1, ...daily.map((d) => d.pv));
  const nice = Math.ceil(max / 5) * 5 || 5;
  const n = daily.length;
  const slot = (W - L - R) / n;
  const bw = Math.max(2, Math.min(22, slot * 0.62));
  const y = (v: number) => T + (H - T - B) * (1 - v / nice);
  const x = (i: number) => L + slot * i + slot / 2;
  const grid = [0, 0.5, 1]
    .map((f) => `<line x1="${L}" x2="${W - R}" y1="${y(nice * f)}" y2="${y(nice * f)}" class="grid"/><text x="${L - 8}" y="${y(nice * f) + 4}" class="axis" text-anchor="end">${fmtInt(Math.round(nice * f))}</text>`)
    .join("");
  const bars = daily
    .map((d, i) => `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${y(d.pv).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - B - y(d.pv)).toFixed(1)}" rx="2" class="bar"><title>${esc(d.day)}: ${d.pv} pageviews, ${d.uv} visitors</title></rect>`)
    .join("");
  const line = daily.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.uv).toFixed(1)}`).join("");
  const every = Math.ceil(n / 8);
  const labels = daily
    .map((d, i) => ((i % every === 0 && n - 1 - i >= every / 2) || i === n - 1 ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" class="axis" text-anchor="middle">${esc(d.day.slice(5))}</text>` : ""))
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pageviews and visitors per day">${grid}${bars}<path d="${line}" class="line"/>${labels}</svg>`;
}

function table(title: string, rows: Row[], empty = "Nothing yet"): string {
  const max = Math.max(1, ...rows.map((r) => r.n));
  const body = rows.length
    ? rows
        .map((r) => `<tr><td><span class="meter" style="width:${((r.n / max) * 100).toFixed(1)}%"></span><span class="lbl">${esc(r.label ?? "Unknown")}</span></td><td class="num">${fmtInt(r.n)}</td></tr>`)
        .join("")
    : `<tr><td class="empty" colspan="2">${empty}</td></tr>`;
  return `<section class="card"><h2>${title}</h2><table>${body}</table></section>`;
}

const BOT_REASON: Record<string, string> = {
  ua: "Crawler or script",
  "no-ua": "No browser signature",
  webdriver: "Automated browser",
  origin: "Not sent from the site",
  datacenter: "Cloud server network",
  "quick-exit": "Left in under 1s",
};

export function renderDash(d: DashData, email: string): string {
  const t = d.totals, p = d.previous;
  const pages = d.pages.length
    ? d.pages
        .map((r) => `<tr><td class="lbl">${esc(r.path)}</td><td class="num">${fmtInt(r.pv)}</td><td class="num">${fmtInt(r.uv)}</td><td class="num">${fmtDur(r.avg_ms)}</td></tr>`)
        .join("")
    : `<tr><td class="empty" colspan="4">Nothing yet</td></tr>`;
  const botsTotal = d.bots.reduce((s, r) => s + r.n, 0);
  const bots = d.bots.map((r) => ({ label: BOT_REASON[r.label ?? ""] ?? r.label, n: r.n }));
  const ranges = RANGES.map((r) => `<a href="?range=${r}"${r === d.range ? ' aria-current="page"' : ""}>${r} days</a>`).join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Portfolio analytics</title>
<style>
:root{--bg:#141415;--card:#0b0b0c;--fg:#dcd8d2;--muted:#8f8b86;--faint:#232325;--accent:#c9c4bc;--line:#7aa2f7;--up:#8fbf8f;--down:#d99a8f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 "Inter Tight",ui-sans-serif,system-ui,"Segoe UI",sans-serif}
main{max-width:1100px;margin:0 auto;padding:2.5rem 1.25rem 4rem}
header{display:flex;flex-wrap:wrap;gap:1rem;align-items:baseline;justify-content:space-between;margin-bottom:1.75rem}
h1{font:400 2rem/1 "Instrument Serif",Georgia,serif;text-transform:uppercase;letter-spacing:.05em;margin:0}
nav a{color:var(--muted);text-decoration:none;margin-left:1rem;font-size:.9rem}nav a[aria-current]{color:var(--fg);border-bottom:1px solid var(--fg)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1rem;margin-bottom:1rem}
.tile,.card{background:var(--card);border-radius:1.1rem;padding:1.25rem 1.4rem}
.tile-label,h2{font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);font-weight:500;margin:0 0 .6rem}
.tile-value{font-size:2rem;font-weight:500;letter-spacing:-.02em}
.delta{display:block;font-size:.8rem;color:var(--muted)}.delta.up{color:var(--up)}.delta.down{color:var(--down)}
.chart{margin-bottom:1rem}.legend{display:flex;gap:1.25rem;font-size:.8rem;color:var(--muted);margin:-.2rem 0 .6rem}
.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:.4rem;vertical-align:-1px}
svg{width:100%;height:auto;display:block}.grid{stroke:var(--faint)}.axis{fill:var(--muted);font-size:11px}
.bar{fill:var(--accent);opacity:.85}.line{fill:none;stroke:var(--line);stroke-width:2}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1rem;margin-bottom:1rem}
table{width:100%;border-collapse:collapse}td,th{padding:.35rem 0;font-size:.9rem}th{text-align:right;color:var(--muted);font-weight:500;font-size:.75rem}th:first-child{text-align:left}
td{position:relative}.num{text-align:right;font-variant-numeric:tabular-nums;width:5.5rem}
.lbl{position:relative;word-break:break-all}.meter{position:absolute;left:0;top:15%;height:70%;background:var(--faint);border-radius:4px}
.empty{color:var(--muted)}.note{color:var(--muted);font-size:.8rem;margin-top:2rem}
</style></head><body><main>
<header><h1>Portfolio analytics</h1><nav>${ranges}</nav></header>
<div class="tiles">
${tile("Visitors", fmtInt(t.visitors), delta(t.visitors, p.visitors))}
${tile("Pageviews", fmtInt(t.pageviews), delta(t.pageviews, p.pageviews))}
${tile("Avg time on page", fmtDur(t.avg_ms), delta(t.avg_ms, p.avg_ms))}
${tile("Bounce rate", fmtPct(t.bounce), delta(t.bounce, p.bounce, true))}
</div>
<section class="card chart"><h2>Per day</h2><div class="legend"><span><i style="background:var(--accent)"></i>Pageviews</span><span><i style="background:var(--line)"></i>Visitors</span></div>${chart(d.daily)}</section>
<section class="card" style="margin-bottom:1rem"><h2>Pages</h2><table><tr><th>Path</th><th>Views</th><th>Visitors</th><th>Avg time</th></tr>${pages}</table></section>
<div class="grid2">
${table("Referrers", d.referrers)}
${table("Countries", d.countries)}
${table("Devices", d.devices)}
${table("Browsers", d.browsers)}
${table("Custom events", d.events, "No custom events yet")}
${table(`Bots filtered out (${fmtInt(botsTotal)})`, bots, "No bots caught")}
</div>
<p class="note">Last ${d.range} days, UTC. Visitors are counted per day with a salted hash that changes daily; no cookies, no raw IPs. Bots are kept out of every number above. Signed in as ${esc(email)}.</p>
</main></body></html>`;
}
