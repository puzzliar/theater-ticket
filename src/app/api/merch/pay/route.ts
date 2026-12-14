import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { HOLD_MINUTES, SITE_URL } from "@/lib/constants";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanupExpiredMerchOrders, finalizeMerchOrder, loadMerchOrderByToken } from "@/lib/merch-server";

// 決済待ちの事前物販注文の支払い再開(manage_token で本人特定)
export async function POST(req: NextRequest) {
  const { token } = (await req.json()) as { token?: string };
  if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });

  await cleanupExpiredMerchOrders();
  const order = await loadMerchOrderByToken(token);
  if (!order) return NextResponse.json({ error: "注文が見つかりません" }, { status: 404 });
  if (order.payment_status === "paid") return NextResponse.json({ url: `${SITE_URL}/merch/${token}` });
  if (order.status !== "active") {
    return NextResponse.json({ error: "お支払い期限が過ぎたため、この注文は取り消されました。お手数ですが再度ご注文ください" }, { status: 400 });
  }

  const stripe = getStripe();
  if (!stripe) {
    await finalizeMerchOrder(order.id, "mock");
    return NextResponse.json({ url: `${SITE_URL}/merch/${token}?paid=1&mock=1` });
  }
  // 前回の Checkout Session を失効させて二重決済を防ぎ、在庫の引当期限を延長してから新しいセッションを作る
  if (order.stripe_session_id) {
    const prev = await stripe.checkout.sessions.retrieve(order.stripe_session_id).catch(() => null);
    if (prev?.status === "complete") {
      // 決済済み(Webhook 未着): ここで確定する
      await finalizeMerchOrder(order.id, "stripe", (prev.payment_intent as string) ?? undefined);
      return NextResponse.json({ url: `${SITE_URL}/merch/${token}?paid=1` });
    }
    if (prev?.status === "open") await stripe.checkout.sessions.expire(prev.id).catch(() => null);
  }
  const { data: extended } = await supabaseAdmin()
    .from("tk_merch_orders")
    .update({ expires_at: new Date(Date.now() + HOLD_MINUTES * 60 * 1000).toISOString() })
    .eq("id", order.id)
    .eq("status", "active")
    .eq("payment_status", "pending")
    .select("id");
  if (!extended?.length) return NextResponse.json({ error: "注文の状態が変わりました。ページを再読み込みしてください" }, { status: 409 });

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: order.buyer_email ?? undefined,
    line_items: [
      { price_data: { currency: "jpy", product_data: { name: "公演グッズ" }, unit_amount: order.total }, quantity: 1 },
    ],
    metadata: { merch_order_id: order.id },
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
    success_url: `${SITE_URL}/merch/${token}?paid=1`,
    cancel_url: `${SITE_URL}/merch/${token}`,
  });
  await supabaseAdmin().from("tk_merch_orders").update({ stripe_session_id: session.id }).eq("id", order.id);
  return NextResponse.json({ url: session.url });
}
