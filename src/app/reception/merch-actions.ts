"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelMerchOrder, createMerchOrder, fulfillMerchOrder, MerchError, type MerchCartItem } from "@/lib/merch-server";
import { merchOrderNo } from "@/lib/merch";

function revalidate(eventId: string) {
  revalidatePath(`/reception/merch/${eventId}`);
  revalidatePath(`/admin/e/${eventId}/merch`);
  revalidatePath(`/admin/e/${eventId}/zagumi`);
  revalidatePath("/cast");
}

export type DoorSaleResult = { ok: true; orderNo: string; total: number } | { ok: false; error: string };

// 当日物販の会計(現金)。在庫を引き当てて「支払済み・受け渡し済み」の注文を記録する
export async function recordDoorSale(
  eventId: string,
  payload: { items: MerchCartItem[]; castId: string | null; buyerName: string },
): Promise<DoorSaleResult> {
  const user = await requireRole("staff", "admin");
  try {
    const { order, total } = await createMerchOrder({
      eventId,
      channel: "door",
      castId: payload.castId || null,
      buyerName: (payload.buyerName ?? "").trim().slice(0, 100),
      buyerEmail: null,
      pickupStageId: null,
      items: Array.isArray(payload.items) ? payload.items : [],
      createdBy: user.userId,
    });
    revalidate(eventId);
    return { ok: true, orderNo: merchOrderNo(order.id), total };
  } catch (e) {
    if (e instanceof MerchError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "記録に失敗しました。もう一度お試しください" };
  }
}

async function loadOrder(eventId: string, orderId: string) {
  const { data } = await supabaseAdmin()
    .from("tk_merch_orders")
    .select("id, channel, status")
    .eq("id", orderId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!data) throw new Error("注文が見つかりません");
  return data;
}

// 当日物販の打ち間違い等の取消(現金返金・在庫戻し)。事前物販の取消・返金は主催のみ
export async function voidDoorSale(eventId: string, orderId: string) {
  const user = await requireRole("staff", "admin");
  const order = await loadOrder(eventId, orderId);
  if (order.channel !== "door") throw new Error("事前物販の取消は主催者が行います");
  await cancelMerchOrder({ orderId, actorUserId: user.userId, reason: "door_void" });
  revalidate(eventId);
}

// 事前物販の受け渡し
export async function handOverPreorder(eventId: string, orderId: string, undo: boolean) {
  const user = await requireRole("staff", "admin");
  const order = await loadOrder(eventId, orderId);
  if (order.channel !== "online") throw new Error("事前物販の注文ではありません");
  await fulfillMerchOrder(orderId, user.userId, undo);
  revalidate(eventId);
}
