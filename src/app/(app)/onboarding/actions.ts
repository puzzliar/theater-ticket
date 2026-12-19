"use server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/core/session";
import { PRIVACY_VERSION, TERMS_VERSION, parseParts } from "@/lib/core/types";
import { getSettings } from "@/lib/rehearsal/profile";

export interface OnboardingState {
  ok: boolean;
  next?: string;
  error?: string;
}

function safeNext(next: string): string {
  return next.startsWith("/") && !next.startsWith("//") ? next : "/me";
}

// 初回設定の保存。遷移はクライアント側で行う(redirect だとクライアントの画面遷移が確定せず、
// フォームに留まったまま何度も送信される事象があったため、結果を返してフォーム側で確実に移動する)
export async function completeOnboarding(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const me = await getSessionUser();
  if (!me) return { ok: true, next: `/login?next=${encodeURIComponent("/onboarding")}` };
  const next = safeNext(String(formData.get("next") ?? "/me"));
  const displayName = String(formData.get("display_name") ?? "").trim();
  const parts = parseParts(formData.getAll("parts"));
  if (!displayName) return { ok: false, error: "表示名を入力してください" };
  if (parts.length === 0) return { ok: false, error: "主な関わり方を 1 つ以上選んでください" };
  if (formData.get("terms") !== "on" || formData.get("sharing") !== "on") return { ok: false, error: "利用規約・プライバシーポリシーと空き時間の共有への同意が必要です" };
  const admin = supabaseAdmin();
  const now = new Date().toISOString();
  // 主催・制作だけを選んだ人は主催者モードから始める(キャストも選んでいれば出演者モード)
  const activeMode = parts.includes("organizer") && !parts.includes("cast") ? "organizer" : "cast";
  const { error } = await admin
    .from("core_profiles")
    .update({ display_name: displayName, default_part: parts[0], parts, active_mode: activeMode, onboarded_at: me.profile.onboarded_at ?? now, updated_at: now })
    .eq("id", me.id);
  if (error) return { ok: false, error: "保存できませんでした。時間をおいてもう一度お試しください" };
  // 同意の記録は初回だけ(連打や再送信で重複させない)
  if (!me.profile.onboarded_at) {
    await admin.from("core_consents").insert([
      { profile_id: me.id, kind: "terms", version: TERMS_VERSION, granted: true },
      { profile_id: me.id, kind: "privacy", version: PRIVACY_VERSION, granted: true },
      { profile_id: me.id, kind: "availability_sharing", version: TERMS_VERSION, granted: true },
      { profile_id: me.id, kind: "marketing", version: TERMS_VERSION, granted: formData.get("marketing") === "on" },
    ]);
  }
  await getSettings(me.id);
  // 参加者レコードの表示名も追従(本人紐づけ済み分)
  await admin.from("rh_participants").update({ display_name: displayName }).eq("profile_id", me.id);
  return { ok: true, next };
}
