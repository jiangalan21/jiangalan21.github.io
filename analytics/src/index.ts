import { verifyAccess } from "./access";
import { collect } from "./collect";
import { loadDash, RANGES, renderDash } from "./dash";

export interface Env {
  DB: D1Database;
  SITE_ORIGIN: string;
  SALT_SECRET: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  OWNER_EMAIL: string;
}

const RETENTION_DAYS = 396; // about 13 months
const MAX_BODY = 2048;
const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));

function cors(env: Env): HeadersInit {
  return { "Access-Control-Allow-Origin": env.SITE_ORIGIN, Vary: "Origin" };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    // Tolerate a trailing slash (/dash/) and send the bare Worker address to the dashboard.
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
    if (path === "/" && request.method === "GET") return Response.redirect(new URL("/dash", url).toString(), 302);

    // Beacon from the site: sendBeacon posts a small JSON string as text/plain (no CORS preflight).
    if (path === "/e" && request.method === "POST") {
      const text = await request.text();
      if (text.length > MAX_BODY) return new Response(null, { status: 413, headers: cors(env) });
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return new Response(null, { status: 400, headers: cors(env) });
      }
      if (!body || typeof body !== "object") return new Response(null, { status: 400, headers: cors(env) });
      // Without the salt, visitor hashes would be guessable, so nothing is stored until it's set.
      if (env.SALT_SECRET) await collect(request, env, body as Record<string, unknown>, "beacon");
      return new Response(null, { status: 204, headers: cors(env) });
    }

    // Fallback for visitors without JavaScript: <noscript><img src=".../p.gif?p=/path"></noscript>
    if (path === "/p.gif" && request.method === "GET") {
      if (env.SALT_SECRET) ctx.waitUntil(collect(request, env, { t: "pv", p: url.searchParams.get("p") }, "pixel").catch(() => false));
      return new Response(GIF, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
    }

    if (path === "/dash" && request.method === "GET") {
      const email = await verifyAccess(request, env);
      if (!email) return new Response("Not authorized", { status: 403 });
      const asked = Number(url.searchParams.get("range"));
      const range = (RANGES as readonly number[]).includes(asked) ? asked : 30;
      const html = renderDash(await loadDash(env, range), email);
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }

    if (path === "/robots.txt") {
      return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain" } });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...cors(env), "Access-Control-Allow-Methods": "POST", "Access-Control-Max-Age": "86400" } });
    }
    return new Response("Not found", { status: 404 });
  },

  // Daily: delete events older than about 13 months.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await env.DB.prepare("DELETE FROM events WHERE ts < ?").bind(Date.now() - RETENTION_DAYS * 86_400_000).run();
  },
} satisfies ExportedHandler<Env>;
