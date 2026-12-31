import { NextRequest, NextResponse } from "next/server";
import { createOnlineOrder, finalizeOrder, OrderError, type CartItem } from "@/lib/orders";
import { getStripe } from "@/lib/stripe";
import { SITE_URL } from "@/lib/constants";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { verifyTurnstile } from "@/lib/turnstile";
import { clientIp, hitRateLimit } from "@/lib/rate-limit";

// 連打・座席の押さえ込み対策の上限
const IP_LIMIT = 20; // 同じ IP から 10 分に 20 回まで（インスタンスごと）
const IP_WINDOW_MS = 10 * 60 * 1000;
const PENDING_PER_EMAIL = 3; // 同じメールの未決済の注文は 30 分に 3 件まで
const PENDING_WINDOW_MS = 30 * 60 * 1000;
const MAX_ITEMS = 20;
const MAX_TOTAL_QTY = 30;

const TOO_MANY = "短い時間に何度も手続きされたため、受付を止めています。しばらくしてからお試しください。";

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    if (ip && hitRateLimit(`checkout:${ip}`, IP_LIMIT, IP_WINDOW_MS)) {
      return NextResponse.json({ error: TOO_MANY }, { status: 429 });
    }

    const body = await req.json();
    const { eventId, stageId, castId, buyerName, buyerEmail, items, turnstileToken } = body as {
      eventId: string;
      stageId: string;
      castId: string | null;
      buyerName: string;
      buyerEmail: string;
      items: CartItem[];
      turnstileToken?: string;
    };
    if (
      typeof eventId !== "string" ||
      typeof stageId !== "string" ||
      typeof buyerName !== "string" ||
      typeof buyerEmail !== "string" ||
      !eventId ||
      !stageId ||
      !buyerName.trim() ||
      buyerName.length > 100 ||
      buyerEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail) ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > MAX_ITEMS
    ) {
      return NextResponse.json({ error: "入力が不正です" }, { status: 400 });
    }
    let totalQty = 0;
    for (const it of items) {
      const q = Number(it?.qty);
      if (!Number.isInteger(q) || q < 1) {
        return NextResponse.json({ error: "入力が不正です" }, { status: 400 });
      }
      totalQty += q;
    }
    if (totalQty > MAX_TOTAL_QTY) {
      return NextResponse.json({ error: `一度に購入できるのは ${MAX_TOTAL_QTY} 枚までです` }, { status: 400 });
    }

    if (!(await verifyTurnstile(turnstileToken, ip))) {
      return NextResponse.json({ error: "ボット対策の確認に失敗しました。もう一度お試しください。" }, { status: 400 });
    }

    // 同じメールで未決済の注文が続いたら止める（インスタンスをまたいでも効く）
    const since = new Date(Date.now() - PENDING_WINDOW_MS).toISOString();
    const { count: pendingCount, error: countErr } = await supabaseAdmin()
      .from("tk_orders")
      .select("id", { count: "exact", head: true })
      .eq("buyer_email", buyerEmail)
      .eq("payment_status", "pending")
      .eq("status", "active")
      .gte("created_at", since);
    if (countErr) console.error(countErr);
    if ((pendingCount ?? 0) >= PENDING_PER_EMAIL) {
      return NextResponse.json({ error: TOO_MANY }, { status: 429 });
    }

    const { order, total } = await createOnlineOrder({
      eventId,
      stageId,
      castId,
      buyerName,
      buyerEmail,
      items,
    });

    const stripe = getStripe();
    if (!stripe) {
      // モック決済モード(Stripe未設定): 即時確定。本番公開前の動作確認用
      await finalizeOrder(order.id, "mock");
      return NextResponse.json({ url: `${SITE_URL}/order/complete?token=${order.manage_token}&mock=1` });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: buyerEmail,
      line_items: [
        {
          price_data: {
            currency: "jpy",
            product_data: { name: "公演チケット" },
            unit_amount: total,
          },
          quantity: 1,
        },
      ],
      metadata: { order_id: order.id },
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      success_url: `${SITE_URL}/order/complete?token=${order.manage_token}`,
      cancel_url: `${SITE_URL}/e/${eventId}/s/${stageId}`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    const message = e instanceof OrderError ? e.message : "エラーが発生しました";
    if (!(e instanceof OrderError)) console.error(e);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
