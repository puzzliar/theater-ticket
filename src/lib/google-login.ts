"use client";

import { supabaseBrowser } from "@/lib/supabase/client";

export type GoogleLoginResult = { ok: true } | { ok: false; reason: "disabled" | "failed" };

// Supabase Auth の公開設定から、Google プロバイダが有効かを確かめる。
// 無効のまま signInWithOAuth を呼ぶと、Supabase の英語の JSON エラー画面(provider is not enabled)に飛ばされるため、先に確認する。
// 設定を取れなかった(通信エラーなど)ときは判断できないので「有効」とみなし、ログインを続ける
async function isGoogleEnabled(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return true;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/settings`, { headers: { apikey: key }, cache: "no-store" });
    if (!res.ok) return true;
    const json = (await res.json()) as { external?: Record<string, boolean> };
    return json.external?.google !== false;
  } catch {
    return true;
  }
}

// Google でのログイン・新規登録を始める。成功すると Google の画面へ遷移するので、戻り値を受け取るのは失敗したときだけ
export async function startGoogleLogin(next: string): Promise<GoogleLoginResult> {
  if (!(await isGoogleEnabled())) return { ok: false, reason: "disabled" };
  const { error } = await supabaseBrowser().auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      // 複数の Google アカウントを使い分ける人が多いため、毎回アカウントを選べるようにする
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) {
    console.error("google login failed", error.message);
    return { ok: false, reason: "failed" };
  }
  return { ok: true };
}

export const GOOGLE_LOGIN_ERROR: Record<"disabled" | "failed", string> = {
  disabled: "Google でのログインは現在準備中です。お手数ですが、メールアドレスでご利用ください。",
  failed: "Google ログインを開始できませんでした。時間をおいて再度お試しください。",
};
