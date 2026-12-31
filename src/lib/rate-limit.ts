import type { NextRequest } from "next/server";

/**
 * 関数のインスタンスごとの簡易な回数制限（固定ウィンドウ）。
 * インスタンスをまたいだ合計は数えないので、これだけでは完全ではない。
 * Turnstile と、DB で数える上限（注文 API 側）と組み合わせて使う。
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5000;

export function hitRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const cur = buckets.get(key);
  if (!cur || cur.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      if (buckets.size >= MAX_KEYS) buckets.clear();
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  cur.count += 1;
  return cur.count > limit;
}

/** Vercel が付ける送信元 IP。取れなければ null。 */
export function clientIp(req: NextRequest): string | null {
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return null;
}
