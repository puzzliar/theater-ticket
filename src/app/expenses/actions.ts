"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/core/session";
import { getPayUserOrThrow, listClaimableProductions } from "@/lib/pay/access";
import { EXPENSE_CATEGORIES, RECEIPT_MAX_BYTES, RECEIPT_MIME_TYPES } from "@/lib/pay/budget";
import { RECEIPT_BUCKET } from "@/lib/pay/budget-server";

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};

// 領収書アップロード用の署名付き URL を発行(ファイル本体はブラウザから直接 Storage へ送る)。
// パスは <本人の profile id>/<uuid>.<拡張子>。申請時に本人のパスであることを確かめる
export async function createReceiptUploadUrl(contentType: string, size: number) {
  const user = await getSessionUser();
  if (!user) return { error: "ログインが必要です" } as const;
  if (!RECEIPT_MIME_TYPES.includes(contentType)) return { error: "画像(JPEG/PNG/WebP/HEIC)か PDF を添付してください" } as const;
  if (size > RECEIPT_MAX_BYTES) return { error: "ファイルサイズは 10MB までです" } as const;
  const path = `${user.id}/${randomUUID()}.${EXT_BY_MIME[contentType]}`;
  const { data, error } = await supabaseAdmin().storage.from(RECEIPT_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: "アップロードの準備に失敗しました" } as const;
  return { path: data.path, token: data.token } as const;
}

export interface SubmitClaimState {
  ok: boolean;
  message: string;
}

export async function submitExpenseClaim(_prev: SubmitClaimState, formData: FormData): Promise<SubmitClaimState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "ログインが必要です" };
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const productionId = get("production_id");
  const category = get("category");
  const description = get("description");
  const payee = get("payee");
  const spentOn = get("spent_on");
  const amount = Number(get("amount").replace(/[,，¥円\s]/g, ""));
  const receiptPath = get("receipt_path") || null;
  const receiptName = get("receipt_name") || null;

  const production = (await listClaimableProductions(user.id)).find((p) => p.id === productionId);
  if (!production) return { ok: false, message: "公演を選んでください" };
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) return { ok: false, message: "費目を選んでください" };
  if (!description) return { ok: false, message: "内容(何に使ったか)を入力してください" };
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, message: "金額は 1 円以上の整数で入力してください" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn)) return { ok: false, message: "支払日を入力してください" };
  // 領収書は本人がアップロードしたパスだけを受け付ける
  if (receiptPath && !new RegExp(`^${user.id}/[0-9a-f-]{36}\\.[a-z]+$`).test(receiptPath)) {
    return { ok: false, message: "領収書ファイルが不正です" };
  }

  const { error } = await supabaseAdmin().from("py_expense_claims").insert({
    org_id: production.org_id,
    production_id: production.id,
    claimant_profile_id: user.id,
    claimant_name: user.profile.display_name || user.email || "",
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
  revalidatePath(`/p/${production.id}/expenses`);
  revalidatePath(`/p/${production.id}`);
  return { ok: true, message: "申請しました。主催者の承認をお待ちください。" };
}

// 承認待ちの自分の申請を取り下げる(領収書も削除)
export async function withdrawExpenseClaim(claimId: string) {
  const user = await getPayUserOrThrow();
  const admin = supabaseAdmin();
  const { data: claim } = await admin
    .from("py_expense_claims")
    .select("id, production_id, status, claimant_profile_id, receipt_path")
    .eq("id", claimId)
    .maybeSingle();
  if (!claim || claim.claimant_profile_id !== user.id) throw new Error("この申請を取り下げる権限がありません");
  if (claim.status !== "pending") throw new Error("承認待ちの申請だけを取り下げられます");
  const { data: deleted } = await admin.from("py_expense_claims").delete().eq("id", claimId).eq("status", "pending").select("id");
  if (!deleted?.length) throw new Error("他の操作で状態が変わりました。再読み込みしてください");
  if (claim.receipt_path) await admin.storage.from(RECEIPT_BUCKET).remove([claim.receipt_path]);
  revalidatePath("/expenses");
  revalidatePath(`/p/${claim.production_id}/expenses`);
  revalidatePath(`/p/${claim.production_id}`);
}
