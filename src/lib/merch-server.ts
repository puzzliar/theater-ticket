import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ORG_ID, HOLD_MINUTES, SITE_URL } from "@/lib/constants";
import { getStripe } from "@/lib/stripe";
import { sendEmail } from "@/lib/email";
import { yen } from "@/lib/format";
import {
  backCastOf,
  backSnapshotOf,
  itemsLabel,
  merchBackByCast,
  merchOrderNo,
  type MerchBackSummary,
  type MerchChannel,
  type MerchOrder,
  type MerchOrderWithItems,
  type MerchProduct,
} from "@/lib/merch";

export class MerchError extends Error {}

export interface MerchCartItem {
  productId: string;
  qty: number;
}

const ORDER_SELECT = "*, tk_merch_order_items(*)";

async function audit(actor: string | null, action: string, id: string, detail: Record<string, unknown>) {
  await supabaseAdmin().from("tk_audit_logs").insert({
    org_id: ORG_ID,
    actor_user_id: actor,
    action,
    target_table: "tk_merch_orders",
    target_id: id,
    detail,
  });
}

type StockLine = { product_id: string; qty: number };

async function consumeStock(lines: StockLine[], products: MerchProduct[]): Promise<void> {
  const { error } = await supabaseAdmin().rpc("tk_merch_consume_stock", { p_items: lines });
  if (!error) return;
  const m = /MERCH_OUT_OF_STOCK:([0-9a-f-]{36})/.exec(error.message);
  if (m) {
    const name = products.find((p) => p.id === m[1])?.name ?? "商品";
    throw new MerchError(`「${name}」は在庫が不足しています`);
  }
  throw new MerchError(error.message);
}

async function restoreStock(lines: StockLine[]): Promise<void> {
  if (lines.length === 0) return;
  const { error } = await supabaseAdmin().rpc("tk_merch_restore_stock", { p_items: lines });
  if (error) throw new MerchError(error.message);
}

function stockLinesOf(items: { product_id: string; qty: number }[]): StockLine[] {
  return items.map((i) => ({ product_id: i.product_id, qty: i.qty }));
}

// 決済されずに期限切れになったオンライン注文を取り消し、引き当てた在庫を戻す(アクセス時に随時)
export async function cleanupExpiredMerchOrders(): Promise<void> {
  const admin = supabaseAdmin();
  const now = new Date().toISOString();
  const { data: expired } = await admin
    .from("tk_merch_orders")
    .update({ status: "cancelled", payment_status: "cancelled", cancelled_at: now, cancel_reason: "expired" })
    .eq("status", "active")
    .eq("payment_status", "pending")
    .eq("payment_method", "online")
    .lt("expires_at", now)
    .select("id, tk_merch_order_items(product_id, qty)");
  for (const o of expired ?? []) {
    await restoreStock(stockLinesOf((o.tk_merch_order_items ?? []) as StockLine[]));
  }
}

// 物販注文の作成。online = 事前物販(決済待ち・在庫を一定時間引き当て) / door = 当日物販(現金受領済み・受け渡し済み)
export async function createMerchOrder(params: {
  eventId: string;
  channel: MerchChannel;
  castId: string | null;
  buyerName: string;
  buyerEmail: string | null;
  pickupStageId: string | null;
  items: MerchCartItem[];
  createdBy?: string | null;
}): Promise<{ order: MerchOrder; total: number }> {
  const admin = supabaseAdmin();
  const merged = new Map<string, number>();
  for (const i of params.items) {
    if (!i?.productId || !Number.isInteger(i.qty) || i.qty <= 0) continue;
    merged.set(i.productId, (merged.get(i.productId) ?? 0) + i.qty);
  }
  if (merged.size === 0) throw new MerchError("商品が選択されていません");

  const [{ data: products, error: pErr }, { data: cast }, { data: stage }] = await Promise.all([
    admin.from("tk_merch_products").select("*").in("id", [...merged.keys()]),
    params.castId
      ? admin.from("tk_casts").select("id").eq("id", params.castId).eq("event_id", params.eventId).maybeSingle()
      : Promise.resolve({ data: null }),
    params.pickupStageId
      ? admin.from("tk_stages").select("id").eq("id", params.pickupStageId).eq("event_id", params.eventId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (pErr) throw new MerchError(pErr.message);
  if (params.castId && !cast) throw new MerchError("ご案内キャストが見つかりません");
  if (params.pickupStageId && !stage) throw new MerchError("受け取りステージが見つかりません");

  const productList = (products ?? []) as MerchProduct[];
  const lines = [...merged.entries()].map(([productId, qty]) => {
    const p = productList.find((x) => x.id === productId);
    if (!p || p.event_id !== params.eventId || !p.is_active) throw new MerchError("販売していない商品が含まれています");
    if (!p.channels.includes(params.channel)) {
      throw new MerchError(`「${p.name}」は${params.channel === "online" ? "事前販売" : "当日販売"}の対象外です`);
    }
    if (qty > p.max_per_order) throw new MerchError(`「${p.name}」は1回のご注文につき${p.max_per_order}点までです`);
    return { product: p, qty };
  });
  const total = lines.reduce((s, l) => s + l.product.price * l.qty, 0);

  // 在庫の引当(全商品まとめてアトミック)
  const stockLines = lines.map((l) => ({ product_id: l.product.id, qty: l.qty }));
  await consumeStock(stockLines, productList);

  const now = new Date().toISOString();
  const isDoor = params.channel === "door";
  const { data: order, error: oErr } = await admin
    .from("tk_merch_orders")
    .insert({
      org_id: ORG_ID,
      event_id: params.eventId,
      channel: params.channel,
      cast_id: params.castId,
      buyer_name: params.buyerName,
      buyer_email: params.buyerEmail || null,
      payment_method: isDoor ? "cash" : "online",
      payment_status: isDoor ? "paid" : "pending",
      total,
      pickup_stage_id: params.pickupStageId,
      fulfillment_status: isDoor ? "fulfilled" : "unfulfilled",
      fulfilled_at: isDoor ? now : null,
      fulfilled_by: isDoor ? (params.createdBy ?? null) : null,
      provider: isDoor ? "cash" : null,
      paid_at: isDoor ? now : null,
      expires_at: isDoor ? null : new Date(Date.now() + HOLD_MINUTES * 60 * 1000).toISOString(),
      created_by: params.createdBy ?? null,
    })
    .select()
    .single();
  if (oErr || !order) {
    await restoreStock(stockLines);
    throw new MerchError(oErr?.message ?? "注文を作成できませんでした");
  }

  const { error: iErr } = await admin.from("tk_merch_order_items").insert(
    lines.map((l) => ({
      org_id: ORG_ID,
      order_id: order.id,
      product_id: l.product.id,
      product_name: l.product.name,
      qty: l.qty,
      unit_price: l.product.price,
      back_cast_id: backCastOf(l.product, params.castId),
      back_snapshot: backSnapshotOf(l.product),
    })),
  );
  if (iErr) {
    await admin.from("tk_merch_orders").delete().eq("id", order.id);
    await restoreStock(stockLines);
    throw new MerchError(iErr.message);
  }

  if (isDoor) await audit(params.createdBy ?? null, "merch.door_sale", order.id, { total });
  return { order: order as MerchOrder, total };
}

// 決済確定(冪等)。Stripe Webhook / モック決済から呼ぶ
export async function finalizeMerchOrder(
  orderId: string,
  provider: "stripe" | "mock",
  paymentIntentId?: string,
): Promise<void> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("tk_merch_orders").select(ORDER_SELECT).eq("id", orderId).maybeSingle();
  const order = data as MerchOrderWithItems | null;
  if (!order) throw new MerchError("注文が見つかりません");
  if (order.payment_status === "paid") return;

  // 決済完了より先に期限切れで取り消されていた場合: 在庫を引き当て直して有効に戻す
  if (order.status === "cancelled") {
    if (order.cancel_reason !== "expired") {
      await audit(null, "merch.paid_after_cancel", orderId, { provider, paymentIntentId });
      return;
    }
    try {
      await consumeStock(stockLinesOf(order.tk_merch_order_items), []);
    } catch (e) {
      // 支払いは受けているため注文は有効にする。在庫超過は主催が確認する
      await audit(null, "merch.oversold", orderId, { message: e instanceof Error ? e.message : String(e) });
    }
  }

  const { data: updated, error } = await admin
    .from("tk_merch_orders")
    .update({
      status: "active",
      payment_status: "paid",
      provider,
      stripe_payment_intent_id: paymentIntentId ?? null,
      paid_at: new Date().toISOString(),
      expires_at: null,
      cancelled_at: null,
      cancel_reason: null,
    })
    .eq("id", orderId)
    .neq("payment_status", "paid")
    .select("id");
  if (error) throw new MerchError(error.message);
  if (!updated?.length) return; // 同時実行で既に確定済み
  await audit(null, "merch.paid", orderId, { provider, total: order.total });

  if (order.buyer_email) {
    const url = `${SITE_URL}/merch/${order.manage_token}`;
    await sendEmail(
      order.buyer_email,
      "【PUZZLIAR】グッズのご購入が完了しました",
      `<p>${order.buyer_name} 様</p><p>グッズのご購入ありがとうございます(注文番号 ${merchOrderNo(order.id)})。</p>` +
        `<p>${itemsLabel(order.tk_merch_order_items)} / 合計 ${yen(order.total)}</p>` +
        `<p>当日、物販受付で以下のページ(QRコード)をご提示ください。</p><p><a href="${url}">${url}</a></p>`,
    );
  }
}

// 取り消し: 在庫を戻し、支払済みなら全額返金(オンラインは Stripe 返金、当日物販は現金返金として記録)
export async function cancelMerchOrder(params: {
  orderId: string;
  actorUserId: string | null;
  reason: string;
}): Promise<void> {
  const admin = supabaseAdmin();
  const { data } = await admin.from("tk_merch_orders").select(ORDER_SELECT).eq("id", params.orderId).maybeSingle();
  const order = data as MerchOrderWithItems | null;
  if (!order) throw new MerchError("注文が見つかりません");
  if (order.status === "cancelled") return;

  const wasPaid = order.payment_status === "paid";
  let stripeRefundId: string | null = null;
  if (wasPaid && order.provider === "stripe") {
    const stripe = getStripe();
    if (stripe && order.stripe_payment_intent_id) {
      const refund = await stripe.refunds.create({ payment_intent: order.stripe_payment_intent_id, amount: order.total });
      stripeRefundId = refund.id;
    }
  }

  // 状態遷移は active の行に限定(二重取り消しで在庫を二重に戻さない)
  const { data: updated, error } = await admin
    .from("tk_merch_orders")
    .update({
      status: "cancelled",
      payment_status: wasPaid ? "refunded" : "cancelled",
      refund_amount: wasPaid ? order.total : 0,
      stripe_refund_id: stripeRefundId,
      cancelled_at: new Date().toISOString(),
      cancelled_by: params.actorUserId,
      cancel_reason: params.reason,
    })
    .eq("id", order.id)
    .eq("status", "active")
    .select("id");
  if (error) throw new MerchError(error.message);
  if (!updated?.length) return;
  await restoreStock(stockLinesOf(order.tk_merch_order_items));
  await audit(params.actorUserId, "merch.cancelled", order.id, {
    reason: params.reason,
    refund: wasPaid ? order.total : 0,
    stripeRefundId,
  });
}

// 受け渡し(事前物販の引き渡し)。支払済みのみ
export async function fulfillMerchOrder(orderId: string, actorUserId: string, undo = false): Promise<void> {
  const admin = supabaseAdmin();
  const q = admin
    .from("tk_merch_orders")
    .update(
      undo
        ? { fulfillment_status: "unfulfilled", fulfilled_at: null, fulfilled_by: null }
        : { fulfillment_status: "fulfilled", fulfilled_at: new Date().toISOString(), fulfilled_by: actorUserId },
    )
    .eq("id", orderId)
    .eq("status", "active")
    .eq("payment_status", "paid")
    .eq("fulfillment_status", undo ? "fulfilled" : "unfulfilled");
  const { error } = await q;
  if (error) throw new MerchError(error.message);
  await audit(actorUserId, undo ? "merch.unfulfilled" : "merch.fulfilled", orderId, {});
}

export async function loadMerchProducts(eventId: string): Promise<MerchProduct[]> {
  const { data } = await supabaseAdmin()
    .from("tk_merch_products")
    .select("*")
    .eq("event_id", eventId)
    .order("sort_order")
    .order("created_at");
  return ((data ?? []) as MerchProduct[]).map((p) => ({ ...p, back_rate: p.back_rate == null ? null : Number(p.back_rate) }));
}

export async function loadMerchOrders(eventId: string): Promise<MerchOrderWithItems[]> {
  const { data } = await supabaseAdmin()
    .from("tk_merch_orders")
    .select(ORDER_SELECT)
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });
  return (data ?? []) as MerchOrderWithItems[];
}

export async function loadMerchOrderByToken(token: string): Promise<MerchOrderWithItems | null> {
  const { data } = await supabaseAdmin().from("tk_merch_orders").select(ORDER_SELECT).eq("manage_token", token).maybeSingle();
  return (data as MerchOrderWithItems | null) ?? null;
}

// 公演のキャスト別物販バック(確定済み注文)。座組精算・予算連動で使う
export async function loadMerchBackByCast(eventId: string): Promise<Map<string, MerchBackSummary>> {
  const { data } = await supabaseAdmin()
    .from("tk_merch_orders")
    .select(ORDER_SELECT)
    .eq("event_id", eventId)
    .eq("status", "active")
    .eq("payment_status", "paid");
  return merchBackByCast((data ?? []) as MerchOrderWithItems[]);
}

// キャスト本人向け: 自分に帰属する明細のみを取得(他キャストの売上は取得しない)
export async function loadMyMerchItems(castId: string) {
  const { data } = await supabaseAdmin()
    .from("tk_merch_order_items")
    .select("qty, unit_price, product_name, back_snapshot, tk_merch_orders!inner(status, payment_status, channel)")
    .eq("back_cast_id", castId)
    .eq("tk_merch_orders.status", "active")
    .eq("tk_merch_orders.payment_status", "paid");
  return (data ?? []) as unknown as {
    qty: number;
    unit_price: number;
    product_name: string;
    back_snapshot: MerchOrderWithItems["tk_merch_order_items"][number]["back_snapshot"];
    tk_merch_orders: { channel: MerchChannel };
  }[];
}
