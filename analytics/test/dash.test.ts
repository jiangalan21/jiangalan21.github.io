import { env } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { resetAccessCache } from "../src/access";
import worker from "../src/index";
import { beacon, call, rows } from "./helpers";

let keys: CryptoKeyPair;
let jwk: JsonWebKey;

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

async function token(claims: Record<string, unknown> = {}) {
  const head = enc({ alg: "RS256", kid: "k1", typ: "JWT" });
  const body = enc({
    aud: ["test-aud"], email: "owner@example.com", iss: "https://team.example.com",
    exp: Math.floor(Date.now() / 1000) + 600, ...claims,
  });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

const dash = (t?: string, q = "") =>
  call(new Request(`https://analytics.example.workers.dev/dash${q}`, { headers: t ? { "Cf-Access-Jwt-Assertion": t } : {} }));

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true, ["sign", "verify"],
  )) as CryptoKeyPair;
  jwk = (await crypto.subtle.exportKey("jwk", keys.publicKey)) as JsonWebKey;
});

afterEach(() => {
  vi.restoreAllMocks();
  resetAccessCache();
});

function mockCerts() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    expect(String(input instanceof Request ? input.url : input)).toBe("https://team.example.com/cdn-cgi/access/certs");
    return Response.json({ keys: [{ ...jwk, kid: "k1" }] });
  });
}

describe("GET /dash", () => {
  it("refuses requests without a valid Access token", async () => {
    mockCerts();
    expect((await dash()).status).toBe(403);
    expect((await dash("not.a.token")).status).toBe(403);
    expect((await dash(await token({ email: "someone@else.com" }))).status).toBe(403);
    expect((await dash(await token({ aud: ["other"] }))).status).toBe(403);
    expect((await dash(await token({ exp: 1 }))).status).toBe(403);
    const t = await token();
    expect((await dash(t.slice(0, -4) + "AAAA")).status).toBe(403);
  });

  it("shows human KPIs per page, leaves bots out, and escapes visitor-supplied text", async () => {
    mockCerts();
    await beacon({ t: "pv", id: "pv000001", p: "/" });
    await beacon({ t: "pv", id: "pv000002", p: "/projects.html" }, { ip: "203.0.113.50" });
    await beacon({ t: "end", id: "pv000002", ms: 30_000, i: true }, { ip: "203.0.113.50" });
    await beacon({ t: "pv", p: "/<script>alert(1)</script>" }, { ip: "203.0.113.51" });
    await beacon({ t: "pv", p: "/secret-bot-page" }, { ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" });
    await beacon({ t: "ev", n: "resume_open", p: "/" });

    const res = await dash(await token(), "?range=7");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    const html = await res.text();
    expect(html).toContain("/projects.html");
    expect(html).toContain("resume_open");
    expect(html).toContain("Crawler or script");
    const pagesTable = html.slice(html.indexOf("<h2>Pages</h2>"), html.indexOf("<h2>Referrers</h2>"));
    expect(pagesTable).toContain("/projects.html");
    expect(pagesTable).not.toContain("/secret-bot-page");
    // The activity feed lists every hit, newest first, with bots marked
    const feed = html.slice(html.indexOf("Recent activity"));
    expect(feed).toContain('class="is-bot"');
    expect(feed).toContain("Bot: Crawler or script");
    expect(feed).toContain("/secret-bot-page");
    expect(feed).toContain("stayed 30s");
    expect(feed).toContain("Event <b>resume_open</b>");
    expect(feed).toMatch(/[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2}:\d{2} [AP]M/);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
    // 3 human pageviews from 3 visitors
    expect(html).toMatch(/Visitors<\/div><div class="tile-value">3</);
    expect(html).toMatch(/Pageviews<\/div><div class="tile-value">3</);
    expect(html).toContain('aria-current="page">7 days');
  });
});

describe("project clicks", () => {
  it("counts project opens and detail expands per project and page, without bots", async () => {
    mockCerts();
    await beacon({ t: "ev", n: "project_open", p: "/", props: { project: "onda" } });
    await beacon({ t: "ev", n: "project_open", p: "/", props: { project: "onda" } }, { ip: "203.0.113.60" });
    await beacon({ t: "ev", n: "project_details", p: "/projects.html", props: { project: "onda" } });
    await beacon({ t: "ev", n: "project_open", p: "/projects.html", props: { project: "Lane" } });
    await beacon({ t: "ev", n: "project_open", p: "/", props: { project: "Dayger" } }, { ua: "curl/8.0" });

    const html = await (await dash(await token())).text();
    const table = html.slice(html.indexOf("<h2>Projects</h2>"), html.indexOf("<h2>Pages</h2>"));
    expect(table).toContain('<td class="lbl">onda</td><td>Landing page</td><td class="num">2</td><td class="num">0</td><td class="num">2</td>');
    expect(table).toContain('<td class="lbl">onda</td><td>Projects page</td><td class="num">0</td><td class="num">1</td>');
    expect(table).toContain('<td class="lbl">Lane</td><td>Projects page</td><td class="num">1</td>');
    expect(table).not.toContain("Dayger");
    const feed = html.slice(html.indexOf("Recent activity"));
    expect(feed).toContain("Opened project <b>onda</b> from");
    expect(feed).toContain("Expanded details of <b>onda</b> on");
  });
});

describe("routing", () => {
  it("sends the bare Worker address to /dash and accepts a trailing slash", async () => {
    const root = await call(new Request("https://analytics.example.workers.dev/"));
    expect(root.status).toBe(302);
    expect(root.headers.get("Location")).toBe("https://analytics.example.workers.dev/dash");
    mockCerts();
    const res = await dash(await token(), "/?range=7");
    expect(res.status).toBe(200);
  });
});

describe("retention", () => {
  it("deletes events older than about 13 months", async () => {
    await beacon({ t: "pv", p: "/" });
    await env.DB.prepare("INSERT INTO events (id, ts, day, type, path, visitor) VALUES ('old00001', ?, '2025-01-01', 'pv', '/', 'x')")
      .bind(Date.now() - 400 * 86_400_000).run();
    await worker.scheduled({} as ScheduledController, env as any);
    expect((await rows()).map((r) => r.id)).not.toContain("old00001");
    expect(await rows()).toHaveLength(1);
  });
});
