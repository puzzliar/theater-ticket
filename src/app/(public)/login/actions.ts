"use server";

import { getAuthStatus } from "@/lib/auth";
import { IS_REHEARSAL } from "@/lib/app";

export type LoginStep = "password" | "mfa_verify" | "mfa_enroll" | "unregistered" | "done";

// チケットの関係者ログインの次の手順。判定はサーバー側(Auth サーバーで検証したトークン)で行う。
// unregistered(チケットの権限なし)は /portal 側で案内する
export async function getLoginStep(): Promise<LoginStep> {
  if (IS_REHEARSAL) return "done";
  const status = await getAuthStatus();
  switch (status.state) {
    case "anonymous":
      return "password";
    case "ok":
      return "done";
    default:
      return status.state;
  }
}
