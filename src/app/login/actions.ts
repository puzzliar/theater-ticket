"use server";

import { getAuthStatus } from "@/lib/auth";

export type LoginStep = "password" | "mfa_verify" | "mfa_enroll" | "unregistered" | "done";

// ログイン画面の次の手順。判定はサーバー側(Auth サーバーで検証したトークン)で行う
export async function getLoginStep(): Promise<LoginStep> {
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
