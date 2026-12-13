"use client";

// Supabase Auth で Google ログインが有効かを確かめる。
// 無効のまま signInWithOAuth を呼ぶと、ブラウザが Supabase の /authorize に移動して
// 「provider is not enabled」の JSON がそのまま表示されてしまう(2026-12-13 に新プロジェクト移行後に発生)。
// 公開の設定 API(/auth/v1/settings)を先に読み、無効なら画面内でエラーを出す。
// 確認自体に失敗したとき(通信エラーなど)は null を返し、呼び出し側は通常どおり進める。
export async function isGoogleLoginEnabled(): Promise<boolean | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { external?: Record<string, boolean> };
    if (!json.external || typeof json.external.google !== "boolean") return null;
    return json.external.google;
  } catch {
    return null;
  }
}

export const GOOGLE_LOGIN_DISABLED_TEXT =
  "現在 Google での登録・ログインを準備中です。お手数ですが、メールアドレスでご利用ください(あとから設定画面で Google と連携できます)。";
