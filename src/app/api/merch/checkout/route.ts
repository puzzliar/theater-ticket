import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import { SITE_URL } from "@/lib/constants";
import { cleanupExpiredMerchOrders, createMerchOrder, finalizeMerchOrder, MerchError, type MerchCartItem } from "@/lib/merch-server";

// 事前物販の購入開始: 在庫を引き当てて決済待ちの注文を作成し、Stripe Checkout へ
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { eventId, castId, buyerName, buyerEmail, pickupStageId, items } = body as {
      eventId: string;
      castId: string | null;
      buyerName: string;
      buyerEmail: string;
      pickupStageId: string | null;
      items: MerchCartItem[];
    };
    if (!eventId || !buyerName?.trim() || !/.+@.+\..+/.test(buyerEmail ?? "") || !Array.isArray(items)) {
      return NextResponse.json({ error: "入力が不正です" }, { status: 400 });
    }
    const { data: event } = await supabaseAdmin().from("tk_events").select("id, is_published").eq("id", eventId).maybeSingle();
    if (!event?.is_published) return NextResponse.json({ error: "公演が見つかりません" }, { status: 404 });

    await cleanupExpiredMerchOrders();
    const { order, total } = await createMerchOrder({
      eventId,
      channel: "online",
      castId: castId || null,
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim(),
      pickupStageId: pickupStageId || null,
      items,
    });

    const stripe = getStripe();
    if (!stripe) {
      // モック決済モード(Stripe未設定): 即時確定
      await finalizeMerchOrder(order.id, "mock");
      return NextResponse.json({ url: `${SITE_URL}/merch/${order.manage_token}?paid=1&mock=1` });
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: buyerEmail.trim(),
      line_items: [
        { price_data: { currency: "jpy", product_data: { name: "公演グッズ" }, unit_amount: total }, quantity: 1 },
      ],
      metadata: { merch_order_id: order.id },
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      success_url: `${SITE_URL}/merch/${order.manage_token}?paid=1`,
      cancel_url: `${SITE_URL}/merch/${order.manage_token}`,
    });
    await supabaseAdmin().from("tk_merch_orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return NextResponse.json({ url: session.url });
  } catch (e) {
    const message = e instanceof MerchError ? e.message : "エラーが発生しました";
    if (!(e instanceof MerchError)) console.error(e);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
