import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import worker from "../src/index";

export const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

export async function call(request: Request) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(request, env as any, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

export function beacon(body: unknown, opts: { ua?: string; ip?: string; origin?: string | null; asn?: number; country?: string } = {}) {
  const headers: Record<string, string> = {
    "Content-Type": "text/plain",
    "User-Agent": opts.ua ?? CHROME,
    "CF-Connecting-IP": opts.ip ?? "203.0.113.7",
  };
  if (opts.origin !== null) headers.Origin = opts.origin ?? "https://jiangalan21.github.io";
  return call(
    new Request("https://analytics.example.workers.dev/e", {
      method: "POST",
      headers,
      body: typeof body === "string" ? body : JSON.stringify(body),
      cf: { asn: opts.asn ?? 7922, country: opts.country ?? "US" } as any,
    }),
  );
}

export async function rows() {
  const { results } = await env.DB.prepare("SELECT * FROM events ORDER BY rowid").all<any>();
  return results as any[];
}
