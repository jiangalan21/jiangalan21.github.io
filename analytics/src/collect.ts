import { browserOf, checkBot, deviceOf, normalizePath, osOf, referrerHost } from "./classify";
import type { Env } from "./index";

export const MAX_EVENTS_PER_MINUTE = 30;
const ID_RE = /^[a-z0-9]{8,24}$/i;
const NAME_RE = /^[a-z0-9_.:-]{1,40}$/i;

type Payload = {
  t?: unknown; // 'pv' pageview, 'end' leaving a page, 'ev' custom event
  id?: unknown; // pageview id made in the browser, links 'end' back to its pageview
  p?: unknown; // path
  r?: unknown; // document.referrer
  w?: unknown; // screen width
  wd?: unknown; // navigator.webdriver
  ms?: unknown; // visible time on page
  i?: unknown; // the visitor scrolled, clicked or typed
  n?: unknown; // custom event name
  props?: unknown;
};

const day = (ts: number) => new Date(ts).toISOString().slice(0, 10);

async function visitorHash(env: Env, ts: number, ip: string, ua: string): Promise<string> {
  // The salt changes every day, so the same person can't be linked across days and no raw IP is stored.
  const data = new TextEncoder().encode(`${env.SALT_SECRET}|${day(ts)}|${ip}|${ua}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomId(): string {
  return [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 16);
}

async function overLimit(env: Env, visitor: string, ts: number): Promise<boolean> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM events WHERE visitor = ? AND ts > ?")
    .bind(visitor, ts - 60_000)
    .first<{ n: number }>();
  return (row?.n ?? 0) >= MAX_EVENTS_PER_MINUTE;
}

// Records one event. Returns false when it was dropped (bad input or a flood).
export async function collect(
  request: Request,
  env: Env,
  body: Payload,
  via: "beacon" | "pixel",
  now = Date.now(),
): Promise<boolean> {
  const ua = request.headers.get("User-Agent") ?? "";
  const ip = request.headers.get("CF-Connecting-IP") ?? "0.0.0.0";
  const cf = (request as Request & { cf?: IncomingRequestCfProperties }).cf;
  const visitor = await visitorHash(env, now, ip, ua);

  const type = body.t;
  if (type === "end") {
    // Time on page for an earlier pageview by the same visitor. A pageview left within a second
    // without any scroll, click or key press is treated as a bot.
    if (typeof body.id !== "string" || !ID_RE.test(body.id)) return false;
    const ms = Math.max(0, Math.min(Number(body.ms) || 0, 6 * 3600_000));
    const interacted = body.i ? 1 : 0;
    const quick = ms < 1000 && !interacted;
    // The browser sends this each time the page is hidden, with the running total, so a later
    // update can clear an earlier quick-exit flag. Flags set for any other reason stay.
    await env.DB.prepare(
      `UPDATE events SET duration_ms = ?, interacted = MAX(interacted, ?),
         bot_reason = CASE
           WHEN is_bot = 1 AND bot_reason IS NOT 'quick-exit' THEN bot_reason
           WHEN ? THEN 'quick-exit' ELSE NULL END,
         is_bot = CASE
           WHEN is_bot = 1 AND bot_reason IS NOT 'quick-exit' THEN 1
           WHEN ? THEN 1 ELSE 0 END
       WHERE id = ? AND visitor = ? AND type = 'pv'`,
    )
      .bind(Math.round(ms), interacted, quick ? 1 : 0, quick ? 1 : 0, body.id, visitor)
      .run();
    return true;
  }
  if (type !== "pv" && type !== "ev") return false;

  const path = normalizePath(body.p);
  if (!path) return false;
  const id = typeof body.id === "string" && ID_RE.test(body.id) ? body.id : randomId();

  let name: string | null = null;
  let props: string | null = null;
  if (type === "ev") {
    if (typeof body.n !== "string" || !NAME_RE.test(body.n)) return false;
    name = body.n;
    if (body.props && typeof body.props === "object") props = JSON.stringify(body.props).slice(0, 500);
  }

  if (await overLimit(env, visitor, now)) return false;

  // The beacon must come from the site itself; the no-JS pixel is checked by its Referer instead.
  const originOk =
    via === "beacon"
      ? request.headers.get("Origin") === env.SITE_ORIGIN
      : (request.headers.get("Referer") ?? "").startsWith(env.SITE_ORIGIN + "/");
  const bot = checkBot({ ua, asn: cf?.asn as number | undefined, originOk, webdriver: body.wd === true || body.wd === 1 });
  const width = typeof body.w === "number" ? body.w : undefined;

  await env.DB.prepare(
    `INSERT OR IGNORE INTO events
       (id, ts, day, type, name, path, referrer, visitor, country, browser, os, device, props, is_bot, bot_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      now,
      day(now),
      type,
      name,
      path,
      referrerHost(via === "pixel" ? null : body.r, env.SITE_ORIGIN),
      visitor,
      (cf?.country as string | undefined) ?? null,
      browserOf(ua),
      osOf(ua),
      deviceOf(ua, width),
      props,
      bot.isBot ? 1 : 0,
      bot.reason,
    )
    .run();
  return true;
}
