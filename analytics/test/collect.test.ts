import { describe, expect, it } from "vitest";
import { beacon, call, IPHONE, rows } from "./helpers";

describe("POST /e", () => {
  it("stores a human pageview with its path and labels", async () => {
    const res = await beacon({ t: "pv", id: "abc12345", p: "/projects/one-4-one.html", r: "https://www.linkedin.com/feed", w: 390 }, { ua: IPHONE });
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://jiangalan21.github.io");
    const [r] = await rows();
    expect(r).toMatchObject({ id: "abc12345", type: "pv", path: "/projects/one-4-one.html", referrer: "linkedin.com", country: "US", browser: "Safari", os: "iOS", device: "Mobile", is_bot: 0, bot_reason: null });
    expect(r.visitor).toMatch(/^[0-9a-f]{24}$/);
  });

  it("tracks each page separately", async () => {
    for (const p of ["/", "/index.html", "/projects.html", "/projects/one-4-one.html", "/404.html"]) await beacon({ t: "pv", p });
    expect((await rows()).map((r) => r.path)).toEqual(["/", "/", "/projects.html", "/projects/one-4-one.html", "/404.html"]);
  });

  it("flags bots but keeps the row", async () => {
    await beacon({ t: "pv", p: "/" }, { ua: "curl/8.5.0 (x86_64-pc-linux-gnu)" });
    await beacon({ t: "pv", p: "/" }, { origin: "https://copycat.example" });
    await beacon({ t: "pv", p: "/" }, { origin: null });
    await beacon({ t: "pv", p: "/" }, { asn: 14061 });
    await beacon({ t: "pv", p: "/", wd: true });
    expect((await rows()).map((r) => [r.is_bot, r.bot_reason])).toEqual([[1, "ua"], [1, "origin"], [1, "origin"], [1, "datacenter"], [1, "webdriver"]]);
  });

  it("records time on page, and treats a sub-second exit with no interaction as a bot", async () => {
    await beacon({ t: "pv", id: "stay0001", p: "/" });
    await beacon({ t: "pv", id: "quick001", p: "/" });
    await beacon({ t: "pv", id: "click001", p: "/" });
    await beacon({ t: "end", id: "stay0001", ms: 42_000, i: true });
    await beacon({ t: "end", id: "quick001", ms: 300, i: false });
    await beacon({ t: "end", id: "click001", ms: 400, i: true });
    const byId = Object.fromEntries((await rows()).map((r) => [r.id, r]));
    expect(byId.stay0001).toMatchObject({ duration_ms: 42_000, interacted: 1, is_bot: 0 });
    expect(byId.quick001).toMatchObject({ duration_ms: 300, is_bot: 1, bot_reason: "quick-exit" });
    expect(byId.click001).toMatchObject({ duration_ms: 400, is_bot: 0 });
  });

  it("clears a quick-exit flag when the visitor comes back and stays, but keeps other bot flags", async () => {
    await beacon({ t: "pv", id: "back0001", p: "/" });
    await beacon({ t: "end", id: "back0001", ms: 500, i: false });
    await beacon({ t: "end", id: "back0001", ms: 20_000, i: false });
    await beacon({ t: "pv", id: "bot00001", p: "/" }, { asn: 16509 });
    await beacon({ t: "end", id: "bot00001", ms: 20_000, i: true });
    const byId = Object.fromEntries((await rows()).map((r) => [r.id, r]));
    expect(byId.back0001).toMatchObject({ duration_ms: 20_000, is_bot: 0, bot_reason: null });
    expect(byId.bot00001).toMatchObject({ is_bot: 1, bot_reason: "datacenter" });
  });

  it("only lets the same visitor close their own pageview", async () => {
    await beacon({ t: "pv", id: "mine0001", p: "/" }, { ip: "198.51.100.1" });
    await beacon({ t: "end", id: "mine0001", ms: 10 }, { ip: "198.51.100.2" });
    const [r] = await rows();
    expect(r).toMatchObject({ duration_ms: null, is_bot: 0 });
  });

  it("drops a flood of more than 30 events a minute from one visitor", async () => {
    for (let i = 0; i < 35; i++) await beacon({ t: "pv", p: "/" });
    expect((await rows()).length).toBe(30);
  });

  it("stores custom events and rejects bad ones", async () => {
    await beacon({ t: "ev", n: "resume_open", p: "/", props: { from: "hero" } });
    await beacon({ t: "ev", n: "<script>", p: "/" });
    await beacon({ t: "nope", p: "/" });
    await beacon({ t: "pv", p: "no-slash" });
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ type: "ev", name: "resume_open", props: '{"from":"hero"}' });
  });

  it("rejects oversized and malformed bodies", async () => {
    expect((await beacon("x".repeat(3000))).status).toBe(413);
    expect((await beacon("{not json")).status).toBe(400);
    expect(await rows()).toHaveLength(0);
  });
});

describe("GET /p.gif", () => {
  it("records a no-JS pageview and returns a gif", async () => {
    const res = await call(
      new Request("https://analytics.example.workers.dev/p.gif?p=/projects.html", {
        headers: { "User-Agent": IPHONE, Referer: "https://jiangalan21.github.io/projects.html", "CF-Connecting-IP": "203.0.113.9" },
      }),
    );
    expect(res.headers.get("Content-Type")).toBe("image/gif");
    const [r] = await rows();
    expect(r).toMatchObject({ type: "pv", path: "/projects.html", is_bot: 0 });
  });
});
