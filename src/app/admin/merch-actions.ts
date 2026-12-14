"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ORG_ID } from "@/lib/constants";
import { cancelMerchOrder, fulfillMerchOrder } from "@/lib/merch-server";
import type { MerchBackType, MerchChannel } from "@/lib/merch";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}
function intOf(fd: FormData, key: string, label: string, opts: { min?: number; allowEmpty?: boolean } = {}): number | null {
  const v = str(fd, key).replace(/[,，¥円\s]/g, "");
  if (v === "") {
    if (opts.allowEmpty) return null;
    throw new Error(`${label}を入力してください`);
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n < (opts.min ?? 0)) throw new Error(`${label}は${opts.min ?? 0}以上の整数で入力してください`);
  return n;
}

async function audit(actor: string, action: string, id: string, detail: Record<string, unknown>) {
  await supabaseAdmin().from("tk_audit_logs").insert({
    org_id: ORG_ID,
    actor_user_id: actor,
    action,
    target_table: "tk_merch_products",
    target_id: id,
    detail,
  });
}

function revalidateMerch(eventId: string) {
  revalidatePath(`/admin/e/${eventId}/merch`);
  revalidatePath(`/admin/e/${eventId}/zagumi`);
  revalidatePath(`/admin/e/${eventId}/budget`);
  revalidatePath(`/e/${eventId}/merch`);
  revalidatePath(`/reception/merch/${eventId}`);
  revalidatePath("/cast");
}

// フォームから商品設定(価格・バック・販売チャネル等)を読み取る
async function productFields(eventId: string, fd: FormData) {
  const name = str(fd, "name");
  if (!name) throw new Error("商品名を入力してください");
  const price = intOf(fd, "price", "価格")!;

  const castId = str(fd, "cast_id") || null;
  if (castId) {
    const { data: cast } = await supabaseAdmin().from("tk_casts").select("id").eq("id", castId).eq("event_id", eventId).maybeSingle();
    if (!cast) throw new Error("キャストが見つかりません");
  }

  const backType = (str(fd, "back_type") || "none") as MerchBackType;
  if (!["none", "rate", "fixed"].includes(backType)) throw new Error("物販バックの種類が不正です");
  let backRate: number | null = null;
  let backAmount: number | null = null;
  if (backType === "rate") {
    const pct = Number(str(fd, "back_value").replace(/[%％\s]/g, ""));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw new Error("バック率は0〜100(%)で入力してください");
    backRate = Math.round(pct * 100) / 10000; // 0.01%単位
  } else if (backType === "fixed") {
    backAmount = intOf(fd, "back_value", "1点あたりのバック額")!;
    if (backAmount > price) throw new Error("1点あたりのバック額が価格を超えています");
  }

  const channels = (["online", "door"] as MerchChannel[]).filter((c) => fd.get(`channel_${c}`) === "on");
  if (channels.length === 0) throw new Error("販売方法(事前物販・当日物販)を1つ以上選んでください");

  const maxPerOrder = intOf(fd, "max_per_order", "1回の購入上限", { min: 1, allowEmpty: true }) ?? 10;
  if (maxPerOrder > 99) throw new Error("1回の購入上限は99点までです");

  return {
    name,
    description: str(fd, "description"),
    price,
    cast_id: castId,
    back_type: backType,
    back_rate: backRate,
    back_amount: backAmount,
    channels,
    max_per_order: maxPerOrder,
  };
}

// 在庫欄: 空欄 = 在庫管理しない
function stockOf(fd: FormData): number | null {
  return intOf(fd, "stock", "在庫数", { allowEmpty: true });
}

export async function createMerchProduct(eventId: string, formData: FormData) {
  const user = await requireRole("admin");
  const admin = supabaseAdmin();
  const fields = await productFields(eventId, formData);
  const { count } = await admin
    .from("tk_merch_products")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  const { data, error } = await admin
    .from("tk_merch_products")
    .insert({ org_id: ORG_ID, event_id: eventId, ...fields, stock: stockOf(formData), sort_order: (count ?? 0) + 1 })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await audit(user.userId, "merch.product_created", data.id, { name: fields.name, price: fields.price });
  revalidateMerch(eventId);
}

export async function updateMerchProduct(eventId: string, productId: string, formData: FormData) {
  const user = await requireRole("admin");
  const admin = supabaseAdmin();
  const fields = await productFields(eventId, formData);
  const patch: Record<string, unknown> = {
    ...fields,
    is_active: formData.get("is_active") === "on",
    updated_at: new Date().toISOString(),
  };

  // 在庫は画面表示時の値から変更された場合のみ更新する。表示後に販売で在庫が動いていたら上書きしない
  const stockPrev = str(formData, "stock_prev");
  const stockNew = stockOf(formData);
  const prev = stockPrev === "" ? null : Number(stockPrev);
  const stockChanged = stockNew !== prev;
  if (stockChanged) patch.stock = stockNew;
  let q = admin.from("tk_merch_products").update(patch).eq("id", productId).eq("event_id", eventId);
  if (stockChanged) q = prev === null ? q.is("stock", null) : q.eq("stock", prev);
  const { data, error } = await q.select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) {
    throw new Error(stockChanged ? "表示後に在庫が変動しました。再読み込みしてから在庫数を変更してください" : "商品が見つかりません");
  }
  await audit(user.userId, "merch.product_updated", productId, {
    price: fields.price,
    back_type: fields.back_type,
    ...(stockChanged ? { stock: { from: prev, to: stockNew } } : {}),
  });
  revalidateMerch(eventId);
}

// 販売実績のある商品は削除せず販売停止にする(過去の注文明細から参照されるため)
export async function deleteMerchProduct(eventId: string, productId: string) {
  const user = await requireRole("admin");
  const admin = supabaseAdmin();
  const { count } = await admin
    .from("tk_merch_order_items")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId);
  if ((count ?? 0) > 0) {
    await admin.from("tk_merch_products").update({ is_active: false }).eq("id", productId).eq("event_id", eventId);
    await audit(user.userId, "merch.product_deactivated", productId, {});
  } else {
    const { error } = await admin.from("tk_merch_products").delete().eq("id", productId).eq("event_id", eventId);
    if (error) throw new Error(error.message);
    await audit(user.userId, "merch.product_deleted", productId, {});
  }
  revalidateMerch(eventId);
}

async function assertOrderInEvent(eventId: string, orderId: string) {
  const { data } = await supabaseAdmin().from("tk_merch_orders").select("id").eq("id", orderId).eq("event_id", eventId).maybeSingle();
  if (!data) throw new Error("注文が見つかりません");
}

export async function adminCancelMerchOrder(eventId: string, orderId: string) {
  const user = await requireRole("admin");
  await assertOrderInEvent(eventId, orderId);
  await cancelMerchOrder({ orderId, actorUserId: user.userId, reason: "organizer" });
  revalidateMerch(eventId);
}

export async function adminFulfillMerchOrder(eventId: string, orderId: string, undo: boolean) {
  const user = await requireRole("admin");
  await assertOrderInEvent(eventId, orderId);
  await fulfillMerchOrder(orderId, user.userId, undo);
  revalidateMerch(eventId);
}
