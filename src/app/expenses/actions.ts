"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ORG_ID } from "@/lib/constants";
import { EXPENSE_CATEGORIES, RECEIPT_MAX_BYTES, RECEIPT_MIME_TYPES } from "@/lib/budget";
import { claimableEvents, RECEIPT_BUCKET } from "@/lib/expenses";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};

// 領収書アップロード用の署名付きURLを発行(ファイル本体はブラウザから直接Storageへ送る)
export async function createReceiptUploadUrl(contentType: string, size: number) {
  const user = await requireRole("admin", "staff", "cast");
  if (!RECEIPT_MIME_TYPES.includes(contentType)) {
    return { error: "画像(JPEG/PNG/WebP/HEIC)またはPDFを添付してください" } as const;
  }
  if (size > RECEIPT_MAX_BYTES) return { error: "ファイルサイズは10MBまでです" } as const;
  const path = `${user.userId}/${randomUUID()}.${EXT_BY_MIME[contentType]}`;
  const { data, error } = await supabaseAdmin().storage.from(RECEIPT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: "アップロードの準備に失敗しました" } as const;
  return { path: data.path, token: data.token } as const;
}

export interface SubmitClaimState {
  ok: boolean;
  message: string;
}

export async function submitExpenseClaim(_prev: SubmitClaimState, formData: FormData): Promise<SubmitClaimState> {
  let user;
  try {
    user = await requireRole("admin", "staff", "cast");
  } catch {
    return { ok: false, message: "ログインが必要です" };
  }
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const eventId = get("event_id");
  const category = get("category");
  const description = get("description");
  const payee = get("payee");
  const spentOn = get("spent_on");
  const amount = Number(get("amount").replace(/[,，¥円]/g, ""));
  const receiptPath = get("receipt_path") || null;
  const receiptName = get("receipt_name") || null;

  const events = await claimableEvents(user);
  if (!events.some((e) => e.id === eventId)) return { ok: false, message: "公演を選択してください" };
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, message: "費目を選択してください" };
  }
  if (!description) return { ok: false, message: "内容(何に使ったか)を入力してください" };
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, message: "金額は1円以上の整数で入力してください" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn)) return { ok: false, message: "支払日を入力してください" };
  // 領収書は本人がアップロードしたパスのみ受け付ける
  if (receiptPath && !receiptPath.startsWith(`${user.userId}/`)) {
    return { ok: false, message: "領収書ファイルが不正です" };
  }

  const { error } = await supabaseAdmin().from("tk_expense_claims").insert({
    org_id: ORG_ID,
    event_id: eventId,
    claimant_user_id: user.userId,
    claimant_name: user.displayName || user.email || "",
    category,
    description,
    payee,
    amount,
    spent_on: spentOn,
    receipt_path: receiptPath,
    receipt_name: receiptName,
  });
  if (error) return { ok: false, message: `申請に失敗しました: ${error.message}` };

  revalidatePath("/expenses");
  revalidatePath("/admin/expenses");
  revalidatePath(`/admin/e/${eventId}/budget`);
  return { ok: true, message: "申請しました。主催の承認をお待ちください。" };
}

// 承認待ちの自分の申請を取り下げる(領収書も削除)
export async function withdrawExpenseClaim(claimId: string) {
  const user = await requireRole("admin", "staff", "cast");
  const admin = supabaseAdmin();
  const { data: claim } = await admin
    .from("tk_expense_claims")
    .select("id, event_id, status, claimant_user_id, receipt_path")
    .eq("id", claimId)
    .maybeSingle();
  if (!claim || claim.claimant_user_id !== user.userId) throw new Error("この申請を取り下げる権限がありません");
  if (claim.status !== "pending") throw new Error("承認待ちの申請のみ取り下げできます");
  await admin.from("tk_expense_claims").delete().eq("id", claimId).eq("status", "pending");
  if (claim.receipt_path) await admin.storage.from(RECEIPT_BUCKET).remove([claim.receipt_path]);
  revalidatePath("/expenses");
  revalidatePath("/admin/expenses");
  revalidatePath(`/admin/e/${claim.event_id}/budget`);
}
