import { redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/core/session";
import { profileParts } from "@/lib/core/types";
import OnboardingForm from "./OnboardingForm";

export const dynamic = "force-dynamic";

// 初回設定: 表示名・区分・規約同意・空き時間共有の同意・マーケティング同意(任意)
export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith("/") ? sp.next : "/me";
  const me = await requireSessionUser(`/onboarding?next=${encodeURIComponent(next)}`, { allowNotOnboarded: true });
  if (me.profile.onboarded_at) redirect(next);

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-xl font-bold">はじめに</h1>
        <p className="mt-1 text-sm text-muted">劇団のメンバーに表示される名前と、通知の前提を確認してください。</p>
      </div>
      <OnboardingForm next={next} displayName={me.profile.display_name} parts={profileParts(me.profile)} />
    </div>
  );
}
