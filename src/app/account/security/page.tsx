import { redirect } from "next/navigation";
import { getAppUser, MFA_REQUIRED_ROLES } from "@/lib/auth";
import SecuritySettings from "./SecuritySettings";

export const dynamic = "force-dynamic";

// 関係者のアカウント設定(2段階認証の登録・解除、ログアウト)
export default async function AccountSecurityPage() {
  const user = await getAppUser();
  if (!user) redirect("/login");

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-xl font-bold">アカウント設定</h1>
      <p className="text-sm text-neutral-400">{user.displayName} さん</p>
      <SecuritySettings enrolled={user.mfaEnrolled} required={MFA_REQUIRED_ROLES.includes(user.role)} />
    </div>
  );
}
