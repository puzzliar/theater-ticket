/**
 * Cloudflare Turnstile の検証（公開フォームのボット対策）。
 * TURNSTILE_SECRET_KEY があるときは必ず検証する（検証できなければ通さない）。
 * ないときだけ検証を飛ばす（未導入の状態）。貸切予約システムと同じ方式。
 */
export async function verifyTurnstile(token?: string, remoteIp?: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const params = new URLSearchParams({ secret, response: token });
    if (remoteIp) params.set("remoteip", remoteIp);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    const json = (await res.json()) as { success?: boolean };
    return json?.success === true;
  } catch {
    return false;
  }
}
