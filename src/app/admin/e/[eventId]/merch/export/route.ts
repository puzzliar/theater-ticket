import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadMerchOrders } from "@/lib/merch-server";
import { MERCH_CHANNEL_LABEL, describeBackRule, merchBackByCast, merchOrderNo } from "@/lib/merch";

// 座組物販CSV(明細 + キャスト別物販バック)。Excelで開けるようBOM付きUTF-8
export async function GET(_req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const user = await getAppUser();
  if (!user || user.role !== "admin") return new NextResponse("forbidden", { status: 403 });
  const { eventId } = await ctx.params;
  const admin = supabaseAdmin();
  const { data: event } = await admin.from("tk_events").select("name").eq("id", eventId).maybeSingle();
  if (!event) return new NextResponse("not found", { status: 404 });
  const [orders, { data: casts }] = await Promise.all([
    loadMerchOrders(eventId),
    admin.from("tk_casts").select("id, name").eq("event_id", eventId).order("name"),
  ]);
  const castName = new Map((casts ?? []).map((c) => [c.id, c.name as string]));

  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const row = (cols: unknown[]) => cols.map(esc).join(",");
  const status = (o: (typeof orders)[number]) =>
    o.status === "cancelled"
      ? o.cancel_reason === "expired"
        ? "期限切れ"
        : "取消"
      : o.payment_status === "pending"
        ? "決済待ち"
        : o.channel === "online" && o.fulfillment_status === "unfulfilled"
          ? "支払済・未受渡"
          : "確定";

  const out: string[] = [];
  out.push(row([`【座組物販】${event.name}`]));
  out.push(row(["キャスト", "扱い点数", "扱い売上", "物販バック"]));
  const back = merchBackByCast(orders);
  for (const c of casts ?? []) {
    const b = back.get(c.id);
    out.push(row([c.name, b?.qty ?? 0, b?.sales ?? 0, b?.amount ?? 0]));
  }
  out.push("");
  out.push(row(["【明細】"]));
  out.push(row(["日時", "注文番号", "区分", "状態", "購入者", "扱い", "商品", "単価", "数量", "小計", "バック帰属", "バック条件", "返金額"]));
  for (const o of [...orders].reverse()) {
    for (const i of o.tk_merch_order_items) {
      out.push(row([
        o.created_at,
        merchOrderNo(o.id),
        MERCH_CHANNEL_LABEL[o.channel],
        status(o),
        o.buyer_name,
        o.cast_id ? castName.get(o.cast_id) : "一般",
        i.product_name,
        i.unit_price,
        i.qty,
        i.unit_price * i.qty,
        i.back_cast_id ? castName.get(i.back_cast_id) : "",
        describeBackRule(i.back_snapshot),
        o.refund_amount || "",
      ]));
    }
  }

  return new NextResponse("﻿" + out.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="merch-${eventId}.csv"`,
    },
  });
}
