import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanupExpiredMerchOrders, loadMerchOrderByToken } from "@/lib/merch-server";
import { merchOrderNo } from "@/lib/merch";
import { fmtDateTime, yen } from "@/lib/format";
import MerchPayButton from "./MerchPayButton";

export const dynamic = "force-dynamic";

// 事前物販の購入者ページ(manage_token で認証レス閲覧)。当日はこのページのQRを物販受付で提示する
export default async function MerchOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ paid?: string; mock?: string }>;
}) {
  const { token } = await params;
  const { mock } = await searchParams;
  await cleanupExpiredMerchOrders();
  const order = await loadMerchOrderByToken(token);
  if (!order || order.channel !== "online") notFound();

  const admin = supabaseAdmin();
  const [{ data: event }, { data: stage }] = await Promise.all([
    admin.from("tk_events").select("name, venue_name").eq("id", order.event_id).maybeSingle(),
    order.pickup_stage_id
      ? admin.from("tk_stages").select("name, starts_at").eq("id", order.pickup_stage_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const orderNo = merchOrderNo(order.id);
  const paid = order.status === "active" && order.payment_status === "paid";
  const pending = order.status === "active" && order.payment_status === "pending";
  const qr = paid ? await QRCode.toDataURL(`MERCH:${orderNo}`, { width: 220, margin: 1 }) : null;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <p className="text-sm text-neutral-400">グッズ事前購入</p>
        <h1 className="text-xl font-bold">{event?.name}</h1>
        <p className="text-sm text-neutral-400">{event?.venue_name}</p>
      </div>

      {mock && paid && (
        <p className="rounded-md border border-yellow-700 bg-yellow-900/30 p-3 text-sm text-yellow-300">
          テスト決済モードで確定しました(Stripe未設定のため実際の課金は発生していません)
        </p>
      )}

      <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 text-sm">
        <p className="text-neutral-400">
          注文番号 <span className="font-mono text-neutral-100">{orderNo}</span> ／ {order.buyer_name} 様
        </p>
        <ul className="mt-2 space-y-1">
          {order.tk_merch_order_items.map((i) => (
            <li key={i.id} className="flex justify-between">
              <span>
                {i.product_name} × {i.qty}
              </span>
              <span className="tabular-nums">{yen(i.unit_price * i.qty)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between border-t border-neutral-800 pt-2 font-semibold">
          <span>合計</span>
          <span className="tabular-nums">{yen(order.total)}</span>
        </p>
        {stage && (
          <p className="mt-2 text-neutral-400">
            受け取り: {stage.name}({fmtDateTime(stage.starts_at)} 開演)
          </p>
        )}
        {pending && (
          <>
            <p className="mt-2 text-yellow-400">お支払いが完了していません。</p>
            <MerchPayButton token={token} />
          </>
        )}
        {order.status === "cancelled" && (
          <p className="mt-2 text-neutral-400">
            {order.cancel_reason === "expired"
              ? "お支払い期限が過ぎたため、このご注文は取り消されました。"
              : `このご注文は取り消されました${order.refund_amount > 0 ? `(返金額 ${yen(order.refund_amount)})` : ""}。`}
          </p>
        )}
      </div>

      {paid && (
        <div className="rounded-lg border border-neutral-700 bg-white p-5 text-center text-neutral-900">
          <p className="text-sm font-semibold text-neutral-500">グッズ引換</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-widest">{orderNo}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt="グッズ引換QRコード" className="mx-auto mt-2" />}
          <p className="text-xs text-neutral-500">
            {order.fulfillment_status === "fulfilled"
              ? `✅ お受け取り済み (${fmtDateTime(order.fulfilled_at)})`
              : "公演当日、物販受付でこの画面(注文番号)をご提示ください"}
          </p>
        </div>
      )}
      <p className="text-center text-xs text-neutral-500">このページのURLは第三者に共有しないでください。</p>
    </div>
  );
}
