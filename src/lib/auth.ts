import "server-only";
import { cache } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Role } from "@/lib/types";

export interface AppUser {
  userId: string;
  email: string | null;
  role: Role;
  displayName: string;
  castIds: string[]; // role=cast のとき、本人に紐づく tk_casts.id 一覧
  mfaEnrolled: boolean;
}

// 2段階認証(TOTP)が必須のロール。それ以外のロールは任意だが、認証アプリを登録した人には毎回要求する。
// 変更する場合は DB 側(supabase/migrations/*_tk_mfa_enforcement.sql の tk_mfa_satisfied)と揃えること。
export const MFA_REQUIRED_ROLES: readonly Role[] = ["admin"];

export type AuthStatus =
  | { state: "anonymous" }
  | { state: "unregistered" } // Supabase のユーザーだが、このアプリのアカウント(tk_app_users)がない
  | { state: "mfa_verify"; role: Role } // 認証アプリ登録済みだが、パスワードのみでログインした状態(aal1)
  | { state: "mfa_enroll"; role: Role } // 2段階認証必須のロールで、認証アプリが未登録
  | { state: "ok"; user: AppUser };

// アクセストークンの aal クレーム。トークン自体は直前の getUser(token) で Auth サーバーが検証済み
function tokenAal(accessToken: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
}

// ログイン状態・アプリロール・2段階認証の状態を判定する(1リクエスト内ではキャッシュ)
export const getAuthStatus = cache(async (): Promise<AuthStatus> => {
  const supa = await supabaseServer();
  const {
    data: { session },
  } = await supa.auth.getSession();
  if (!session) return { state: "anonymous" };
  // Cookie 上のセッションは改ざんされうるため、必ず Auth サーバーでトークンを検証する
  const {
    data: { user },
  } = await supa.auth.getUser(session.access_token);
  if (!user) return { state: "anonymous" };

  const admin = supabaseAdmin();
  const { data: appUser } = await admin
    .from("tk_app_users")
    .select("role, display_name")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!appUser) return { state: "unregistered" };
  const role = appUser.role as Role;

  const mfaEnrolled = (user.factors ?? []).some((f) => f.status === "verified");
  const aal2 = tokenAal(session.access_token) === "aal2";
  if (mfaEnrolled && !aal2) return { state: "mfa_verify", role };
  if (!mfaEnrolled && MFA_REQUIRED_ROLES.includes(role)) return { state: "mfa_enroll", role };

  let castIds: string[] = [];
  if (role === "cast") {
    const { data: casts } = await admin.from("tk_casts").select("id").eq("user_id", user.id);
    castIds = (casts ?? []).map((c) => c.id);
  }

  return {
    state: "ok",
    user: {
      userId: user.id,
      email: user.email ?? null,
      role,
      displayName: appUser.display_name,
      castIds,
      mfaEnrolled,
    },
  };
});

// ログイン中ユーザーとアプリロールを取得。未ログイン/未登録/2段階認証が未完了は null
export async function getAppUser(): Promise<AppUser | null> {
  const status = await getAuthStatus();
  return status.state === "ok" ? status.user : null;
}

export async function requireRole(...roles: Role[]): Promise<AppUser> {
  const user = await getAppUser();
  if (!user || !roles.includes(user.role)) {
    throw new Error("権限がありません");
  }
  return user;
}
