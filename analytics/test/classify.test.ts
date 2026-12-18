import { describe, expect, it } from "vitest";
import { browserOf, checkBot, deviceOf, normalizePath, osOf, referrerHost } from "../src/classify";
import { CHROME, IPHONE } from "./helpers";

const ok = { asn: 7922, originOk: true, webdriver: false };

describe("checkBot", () => {
  it("lets a normal browser through", () => {
    expect(checkBot({ ua: CHROME, ...ok })).toEqual({ isBot: false, reason: null });
    expect(checkBot({ ua: IPHONE, ...ok }).isBot).toBe(false);
  });
  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
    "curl/8.5.0 (x86_64-pc-linux-gnu) libcurl/8.5.0",
    "python-requests/2.32.3 (Linux; x86_64; CPython 3.12)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  ])("flags crawler UA %s", (ua) => {
    expect(checkBot({ ua, ...ok })).toEqual({ isBot: true, reason: "ua" });
  });
  it("flags a missing UA, webdriver, wrong origin and cloud networks", () => {
    expect(checkBot({ ua: "", ...ok }).reason).toBe("no-ua");
    expect(checkBot({ ua: CHROME, ...ok, webdriver: true }).reason).toBe("webdriver");
    expect(checkBot({ ua: CHROME, ...ok, originOk: false }).reason).toBe("origin");
    expect(checkBot({ ua: CHROME, ...ok, asn: 16509 }).reason).toBe("datacenter");
  });
});

describe("labels", () => {
  it("names browser, OS and device", () => {
    expect([browserOf(CHROME), osOf(CHROME), deviceOf(CHROME, 1440)]).toEqual(["Chrome", "Windows", "Desktop"]);
    expect([browserOf(IPHONE), osOf(IPHONE), deviceOf(IPHONE, undefined)]).toEqual(["Safari", "iOS", "Mobile"]);
    expect(deviceOf(CHROME, 800)).toBe("Tablet");
  });
  it("normalizes paths and drops query strings", () => {
    expect(normalizePath("/index.html")).toBe("/");
    expect(normalizePath("/projects.html?ref=x#top")).toBe("/projects.html");
    expect(normalizePath("/projects/one-4-one.html")).toBe("/projects/one-4-one.html");
    expect(normalizePath("/projects/")).toBe("/projects");
    expect(normalizePath("https://evil.example/")).toBeNull();
    expect(normalizePath(42)).toBeNull();
  });
  it("keeps only external referring hosts", () => {
    const site = "https://jiangalan21.github.io";
    expect(referrerHost("https://www.linkedin.com/in/someone?x=1", site)).toBe("linkedin.com");
    expect(referrerHost("https://jiangalan21.github.io/projects.html", site)).toBeNull();
    expect(referrerHost("javascript:alert(1)", site)).toBeNull();
    expect(referrerHost("", site)).toBeNull();
  });
});
