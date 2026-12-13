import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanupExpiredMerchOrders, loadMerchOrders, loadMerchProducts } from "@/lib/merch-server";
import { itemsLabel, merchOrderNo } from "@/lib/merch";
import { fmtDateTime, yen } from "@/lib/format";
import MerchRegister from "./MerchRegister";
import PreorderPickup from "./PreorderPickup";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import { voidDoorSale } from "../../merch-actions";

export const dynamic = "force-dynamic";

// レジ締めの営業日(日本時間 5:00 区切り。深夜までの公演・片付けを同じ日として扱う)
function businessDate(iso?: string): string {
  const t = (iso ? new Date(iso).getTime() : Date.now()) - 5 * 60 * 60 * 1000;
  return new Date(t).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
}

// 受け取り一覧の初期選択: 開演4時間後までの回のうち最も早いもの(なければ最後の回)
function currentStage<T extends { starts_at: string }>(stages: T[]): T | undefined {
  const threshold = Date.now() - 4 * 60 * 60 * 1000;
  return stages.find((s) => new Date(s.starts_at).getTime() > threshold) ?? stages[stages.length - 1];
}

// 当日物販レジ(受付スタッフ・主催): 現金販売の記録、事前物販の受け渡し、レジ締め
// キャスト別の売上・バックは表示しない(スタッフへの情報分離)
export default async function ReceptionMerchPage({ params }: { params: Promise<{ eventId: string }> }) {
  const user = await getAppUser();
  if (!user || (user.role !== "staff" && user.role !== "admin")) redirect("/login");
  const { eventId } = await params;
  const admin = supabaseAdmin();

  const { data: event } = await admin.from("tk_events").select("id, name").eq("id", eventId).maybeSingle();
  if (!event) notFound();

  await cleanupExpiredMerchOrders();
  const [products, orders, { data: casts }, { data: stages }] = await Promise.all([
    loadMerchProducts(eventId),
    loadMerchOrders(eventId),
    admin.from("tk_casts").select("id, name").eq("event_id", eventId).order("name"),
    admin.from("tk_stages").select("id, name, starts_at").eq("event_id", eventId).order("starts_at"),
  ]);
  const castName = new Map((casts ?? []).map((c) => [c.id, c.name as string]));
  const doorProducts = products.filter((p) => p.is_active && p.channels.includes("door"));

  // レジ締め: 本日(営業日)の当日物販の現金
  const today = businessDate();
  const doorToday = orders.filter((o) => o.channel === "door" && businessDate(o.created_at) === today);
  const doorTodayActive = doorToday.filter((o) => o.status === "active");
  const cashTotal = doorTodayActive.reduce((s, o) => s + o.total, 0);
  const refundedToday = doorToday.filter((o) => o.status === "cancelled").reduce((s, o) => s + o.refund_amount, 0);

  const preorders = orders
    .filter((o) => o.channel === "online" && o.status === "active" && o.payment_status === "paid")
    .map((o) => ({
      id: o.id,
      orderNo: merchOrderNo(o.id),
      buyerName: o.buyer_name,
      items: itemsLabel(o.tk_merch_order_items),
      stageId: o.pickup_stage_id,
      fulfilled: o.fulfillment_status === "fulfilled",
    }));

  const stageList = stages ?? [];
  const nextStage = currentStage(stageList);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm text-neutral-500">
            <Link href="/reception" className="hover:text-neutral-300">← 受付</Link>
          </p>
          <h1 className="text-xl font-bold">{event.name} ── 物販</h1>
        </div>
        {user.role === "admin" && (
          <Link href={`/admin/e/${eventId}/merch`} className="text-sm text-amber-400 hover:underline">
            物販管理(主催)
          </Link>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">当日物販レジ</h2>
        {doorProducts.length === 0 ? (
          <p className="text-sm text-neutral-400">当日販売する商品がありません(主催の物販管理で登録してください)。</p>
        ) : (
          <MerchRegister
            eventId={eventId}
            products={doorProducts.map((p) => ({
              id: p.id,
              name: p.name,
              price: p.price,
              stock: p.stock,
              castName: p.cast_id ? (castName.get(p.cast_id) ?? null) : null,
            }))}
            casts={(casts ?? []).map((c) => ({ id: c.id, name: c.name }))}
          />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">事前物販の受け渡し</h2>
        <PreorderPickup
          eventId={eventId}
          orders={preorders}
          stages={stageList.map((s) => ({ id: s.id, label: `${s.name}(${fmtDateTime(s.starts_at)})` }))}
          defaultStageId={nextStage?.id ?? ""}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">レジ締め(本日の当日物販・5:00区切り)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
            <p className="text-sm text-neutral-400">現金売上</p>
            <p className="text-2xl font-bold text-amber-400">{yen(cashTotal)}</p>
            <p className="text-xs text-neutral-500">{doorTodayActive.length}件</p>
          </div>
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
            <p className="text-sm text-neutral-400">取消(返金済み)</p>
            <p className="text-2xl font-bold">{yen(refundedToday)}</p>
          </div>
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 text-xs text-neutral-400">
            レジの現金 − 釣り銭準備金 が「現金売上」と一致するか確認してください。
          </div>
        </div>
        <div className="space-y-1 text-sm">
          {doorToday.map((o) => (
            <div key={o.id} className={`flex flex-wrap items-center justify-between gap-2 border-b border-neutral-900 py-1.5 ${o.status === "cancelled" ? "text-neutral-500 line-through" : ""}`}>
              <span>
                {fmtDateTime(o.created_at)} <span className="font-mono text-xs text-neutral-500">{merchOrderNo(o.id)}</span>{" "}
                {itemsLabel(o.tk_merch_order_items)} ／ {yen(o.total)}
              </span>
              {o.status === "active" && (
                <form action={voidDoorSale.bind(null, eventId, o.id)}>
                  <ConfirmSubmit
                    message={`この会計(${yen(o.total)})を取り消します。お客様に現金をお返しください。在庫は戻ります。`}
                    className="text-xs text-red-400 hover:underline"
                  >
                    取消
                  </ConfirmSubmit>
                </form>
              )}
            </div>
          ))}
          {doorToday.length === 0 && <p className="text-neutral-500">本日の当日物販はまだありません</p>}
        </div>
      </section>
    </div>
  );
}
