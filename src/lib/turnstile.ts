import "server-only";

// Cloudflare Turnstile のサーバー側検証(siteverify)。
// https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
//
// - TURNSTILE_SECRET_KEY が未設定の間は検証をスキップする(Stripe/Resend 未設定時と同じ運用方針)。
//   本番では NEXT_PUBLIC_TURNSTILE_SITE_KEY とセットで必ず設定すること(docs/DEPLOY.md)。
// - 検証に使ったトークンは Cloudflare 側で失効する(1回限り・発行から300秒有効)。

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 8000;
// Cloudflare の仕様上トークンは最大 2048 文字
const MAX_TOKEN_LENGTH = 2048;

export type TurnstileAction = "checkout";

export type TurnstileResult =
  | { ok: true; skipped: boolean }
  | { ok: false; reason: "missing-token" | "invalid" | "unavailable"; errorCodes: string[] };

interface SiteverifyResponse {
  success: boolean;
  "error-codes"?: string[];
  action?: string;
  hostname?: string;
  challenge_ts?: string;
}

// Cloudflare 公式テスト用シークレット(1x/2x/3x + 0埋め + AA)。どのトークンでも結果が固定のため本番では無意味
const TEST_SECRET_PATTERN = /^[123]x0{31}AA$/;

let warnedDisabled = false;
let warnedTestSecret = false;

export function turnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

// クライアントに渡すサイトキー。サーバー側で検証が無効なときはウィジェット自体を出さない
export function turnstileSiteKeyForClient(): string | null {
  if (!turnstileEnabled()) return null;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!siteKey) {
    console.error(
      "[turnstile] TURNSTILE_SECRET_KEY は設定されていますが NEXT_PUBLIC_TURNSTILE_SITE_KEY が未設定です。購入がすべて拒否されます。",
    );
    return null;
  }
  return siteKey;
}

// プロキシ(Vercel等)経由のクライアントIP。取得できなければ undefined(remoteip は任意項目)
export function clientIpFrom(headers: Headers): string | undefined {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || undefined;
}

export async function verifyTurnstile(
  token: unknown,
  opts: { action: TurnstileAction; remoteIp?: string },
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === "production" && !warnedDisabled) {
      warnedDisabled = true;
      console.warn("[turnstile] TURNSTILE_SECRET_KEY 未設定のためボット検証をスキップしています");
    }
    return { ok: true, skipped: true };
  }

  if (process.env.NODE_ENV === "production" && TEST_SECRET_PATTERN.test(secret) && !warnedTestSecret) {
    warnedTestSecret = true;
    const onVercelProd = process.env.VERCEL_ENV === "production";
    (onVercelProd ? console.error : console.warn)(
      "[turnstile] TURNSTILE_SECRET_KEY に公式テスト用キーが設定されています。ボット対策として機能しません。",
    );
  }

  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return { ok: false, reason: "missing-token", errorCodes: ["missing-input-response"] };
  }

  const form = new URLSearchParams({ secret, response: token });
  if (opts.remoteIp) form.set("remoteip", opts.remoteIp);

  let data: SiteverifyResponse;
  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[turnstile] siteverify HTTP", res.status);
      return { ok: false, reason: "unavailable", errorCodes: [`http-${res.status}`] };
    }
    data = (await res.json()) as SiteverifyResponse;
  } catch (e) {
    // 検証できない場合は通さない(fail-closed)。決済・在庫確保へは進めない
    console.error("[turnstile] siteverify request failed", e);
    return { ok: false, reason: "unavailable", errorCodes: ["request-failed"] };
  }

  if (!data.success) {
    return { ok: false, reason: "invalid", errorCodes: data["error-codes"] ?? [] };
  }
  // 別の操作用に発行されたトークンの流用を防ぐ。
  // (公式テスト用キーは action を返さないため、返ってきた場合のみ照合する)
  if (data.action && data.action !== opts.action) {
    return { ok: false, reason: "invalid", errorCodes: ["action-mismatch"] };
  }
  return { ok: true, skipped: false };
}
