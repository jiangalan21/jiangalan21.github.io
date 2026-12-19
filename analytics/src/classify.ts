// Turns request details into coarse, non-identifying labels, and decides whether a hit looks like a bot.

// Crawlers, scrapers, link previewers, monitoring and scripted clients.
const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|scrap|fetch|preview|monitor|uptime|pingdom|lighthouse|pagespeed|gtmetrix|headless|phantom|puppeteer|playwright|selenium|webdriver|python|curl|wget|httpclient|okhttp|axios|node-fetch|undici|go-http|java\/|libwww|perl|ruby|postman|insomnia|facebookexternalhit|whatsapp|telegram|discord|slack|skype|embedly|quora link|bitly|vercel|gptbot|chatgpt|oai-searchbot|claude|anthropic|ccbot|perplexity|bytespider|amazonbot|applebot|google-extended|meta-externalagent|diffbot|semrush|ahrefs|mj12|dotbot|petalbot|yandex|baidu|seznam|sogou|exabot|bingpreview/i;

// Networks of cloud and hosting providers. Real visitors browse from home, school or mobile networks.
const CLOUD_ASNS = new Set([
  16509, 14618, 8987, // Amazon AWS
  15169, 396982, 19527, // Google Cloud
  8075, 8068, 8069, // Microsoft Azure
  14061, // DigitalOcean
  16276, // OVH
  24940, // Hetzner
  63949, // Akamai / Linode
  20473, // Vultr
  31898, // Oracle Cloud
  45102, 37963, // Alibaba Cloud
  132203, 45090, // Tencent Cloud
  12876, // Scaleway
  51167, // Contabo
  9009, // M247
  60781, // LeaseWeb
  36352, // ColoCrossing
  212238, // Datacamp / CDN77
]);

export type BotCheck = { isBot: boolean; reason: string | null };

export function checkBot(opts: {
  ua: string;
  asn: number | undefined;
  originOk: boolean;
  webdriver: boolean;
}): BotCheck {
  if (!opts.ua || opts.ua.length < 20) return { isBot: true, reason: "no-ua" };
  if (BOT_UA.test(opts.ua)) return { isBot: true, reason: "ua" };
  if (opts.webdriver) return { isBot: true, reason: "webdriver" };
  if (!opts.originOk) return { isBot: true, reason: "origin" };
  if (opts.asn !== undefined && CLOUD_ASNS.has(opts.asn)) return { isBot: true, reason: "datacenter" };
  return { isBot: false, reason: null };
}

export function browserOf(ua: string): string {
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/Firefox\/|FxiOS/.test(ua)) return "Firefox";
  if (/Chrome\/|CriOS/.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "Other";
}

export function osOf(ua: string): string {
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Android/.test(ua)) return "Android";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/.test(ua)) return "macOS";
  if (/Linux/.test(ua)) return "Linux";
  return "Other";
}

export function deviceOf(ua: string, width: number | undefined): string {
  if (width && width > 0) return width < 768 ? "Mobile" : width < 1024 ? "Tablet" : "Desktop";
  if (/iPad|Tablet/.test(ua)) return "Tablet";
  if (/Mobi|iPhone|Android/.test(ua)) return "Mobile";
  return "Desktop";
}

// Keeps only the path, so query strings and fragments never reach the database.
export function normalizePath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/")) return null;
  let p = raw.split(/[?#]/)[0].slice(0, 200);
  if (p.endsWith("/index.html")) p = p.slice(0, -"index.html".length);
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p || "/";
}

// Referring host only, and nothing for visits from the site itself.
export function referrerHost(raw: unknown, siteOrigin: string): string | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const u = new URL(raw);
    if (u.origin === siteOrigin) return null;
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.replace(/^www\./, "").slice(0, 100);
  } catch {
    return null;
  }
}
