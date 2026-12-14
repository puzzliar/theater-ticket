import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { HOME_AFTER_LOGIN, IS_REHEARSAL } from "@/lib/app";

export const dynamic = "force-dynamic";

// Supabase Auth のコールバック(Google ログイン / メール確認 / パスワード再設定)。
// PKCE の code をセッションに交換し、next へ送る。
// 稽古管理ではオンボーディング(表示名・規約同意)を経由し、チケットではロール別の振り分け(/portal)へ
//
// 戻り先はリクエストを受けたドメイン(origin)にする。セッションの Cookie はこのドメインに付くため、
// NEXT_PUBLIC_SITE_URL と違うドメイン(Vercel のプレビューなど)へ送ると、ログインしたのに未ログインに見えてしまう
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const sp = req.nextUrl.searchParams;
  const next = safeNext(sp.get("next"));

  // Google 側でキャンセルした、または Supabase がエラーで戻してきた場合(?error=...&error_description=...)
  const oauthError = sp.get("error");
  if (oauthError) {
    const desc = sp.get("error_description") ?? "";
    console.error("auth callback returned error", oauthError, sp.get("error_code"), desc);
    return NextResponse.redirect(`${origin}/login?error=${callbackErrorKey(oauthError, sp.get("error_code"), desc)}&next=${encodeURIComponent(next)}`);
  }

  const code = sp.get("code");
  if (!code) return NextResponse.redirect(`${origin}/login?error=auth`);
  const supa = await supabaseServer();
  const { error } = await supa.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("auth callback failed", error.message);
    return NextResponse.redirect(`${origin}/login?error=auth&next=${encodeURIComponent(next)}`);
  }
  if (IS_REHEARSAL) return NextResponse.redirect(`${origin}/onboarding?next=${encodeURIComponent(next)}`);
  return NextResponse.redirect(`${origin}${next}`);
}

function safeNext(v: string | null): string {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : HOME_AFTER_LOGIN;
}

// ログイン画面(LoginForm の ERROR_TEXT)で表示する文言のキーに変換する
function callbackErrorKey(error: string, code: string | null, desc: string): string {
  if (error === "access_denied" && !/expired|invalid/i.test(`${code ?? ""} ${desc}`)) return "google_cancelled";
  if (/expired/i.test(`${code ?? ""} ${desc}`)) return "link_expired";
  if (/provider is not enabled/i.test(desc)) return "google_disabled";
  return "auth";
}
