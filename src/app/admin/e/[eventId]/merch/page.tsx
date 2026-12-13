import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/constants";
import { yen, fmtDateTime } from "@/lib/format";
import { cleanupExpiredMerchOrders, loadMerchOrders, loadMerchProducts } from "@/lib/merch-server";
import {
  MERCH_BACK_TYPE_LABEL,
  MERCH_CHANNEL_LABEL,
  describeBackRule,
  itemsLabel,
  merchBackByCast,
  merchOrderNo,
  summarizeMerch,
  type MerchProduct,
} from "@/lib/merch";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import {
  adminCancelMerchOrder,
  adminFulfillMerchOrder,
  createMerchProduct,
  deleteMerchProduct,
  updateMerchProduct,
} from "../../../merch-actions";

export const dynamic = "force-dynamic";

const inputCls = "rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm";

// 座組物販(主催): 商品・在庫・物販バックの設定、売上(事前物販/当日物販)とキャスト別物販バックの集計、注文管理
export default async function AdminMerchPage({ params }: { params: Promise<{ eventId: string }> }) {
  const user = await getAppUser();
  if (!user || user.role !== "admin") redirect("/login");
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
  const castList = casts ?? [];
  const castName = new Map(castList.map((c) => [c.id, c.name as string]));
  const stageName = new Map((stages ?? []).map((s) => [s.id, s.name as string]));
  const summary = summarizeMerch(orders);
  const backByCast = merchBackByCast(orders);
  const activeOrders = orders.filter((o) => o.status === "active");
  const toFulfill = activeOrders.filter(
    (o) => o.channel === "online" && o.payment_status === "paid" && o.fulfillment_status === "unfulfilled",
  );

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-500">
            <Link href={`/admin/e/${eventId}`} className="hover:text-neutral-300">← {event.name}</Link>
          </p>
          <h1 className="text-2xl font-bold">座組物販</h1>
          <p className="mt-1 text-sm text-neutral-400">
            グッズの事前販売(オンライン決済・当日受け取り)と当日物販(受付レジ)を管理します。物販バックは座組精算・予算に自動で連動します。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link href={`/reception/merch/${eventId}`} className="rounded-md border border-neutral-700 px-3 py-1.5 hover:border-neutral-500">
            当日物販レジ
          </Link>
          <Link href={`/admin/e/${eventId}/zagumi`} className="rounded-md border border-neutral-700 px-3 py-1.5 hover:border-neutral-500">
            座組精算
          </Link>
          <a href={`/admin/e/${eventId}/merch/export`} className="text-amber-400 hover:underline">CSVエクスポート</a>
        </div>
      </div>

      <p className="break-all text-xs text-neutral-500">
        事前販売ページ: <span className="text-amber-400">{SITE_URL}/e/{eventId}/merch</span>
        (キャスト個別URLは末尾に <code>?c=キャストのslug</code>。公演を公開すると表示されます)
      </p>

      {/* サマリ */}
      <section className="grid gap-3 sm:grid-cols-4">
        <Stat label="物販売上(確定)" value={yen(summary.sales)} strong sub={`${summary.orderCount}件`} />
        <Stat
          label="内訳"
          value={yen(summary.online)}
          sub={`事前物販 / 当日物販 ${yen(summary.door)}`}
        />
        <Stat label="物販バック合計" value={yen(summary.backTotal)} sub="座組精算の報酬に自動計上" />
        <Stat
          label="未受け渡し(事前物販)"
          value={`${summary.toFulfill}件`}
          sub={summary.pendingOnline > 0 ? `決済待ち ${yen(summary.pendingOnline)}` : undefined}
        />
      </section>

      {/* 商品別・キャスト別 */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 font-semibold">商品別売上</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-neutral-400">
              <tr className="border-b border-neutral-800">
                <th className="py-1.5">商品</th>
                <th className="py-1.5 text-right">点数</th>
                <th className="py-1.5 text-right">売上</th>
                <th className="py-1.5 text-right">在庫</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const s = summary.byProduct.get(p.id);
                return (
                  <tr key={p.id} className="border-b border-neutral-900">
                    <td className="py-1.5">
                      {p.name}
                      {!p.is_active && <span className="ml-1 text-xs text-neutral-500">(停止中)</span>}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{s?.qty ?? 0}</td>
                    <td className="py-1.5 text-right tabular-nums">{yen(s?.sales ?? 0)}</td>
                    <td className={`py-1.5 text-right tabular-nums ${p.stock === 0 ? "text-red-400" : ""}`}>
                      {p.stock ?? "—"}
                    </td>
                  </tr>
                );
              })}
              {products.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-neutral-500">商品がまだありません</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div>
          <h2 className="mb-2 font-semibold">キャスト別 物販バック</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-neutral-400">
              <tr className="border-b border-neutral-800">
                <th className="py-1.5">キャスト</th>
                <th className="py-1.5 text-right">点数</th>
                <th className="py-1.5 text-right">扱い売上</th>
                <th className="py-1.5 text-right">バック</th>
              </tr>
            </thead>
            <tbody>
              {castList.map((c) => {
                const b = backByCast.get(c.id);
                return (
                  <tr key={c.id} className="border-b border-neutral-900">
                    <td className="py-1.5">{c.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{b?.qty ?? 0}</td>
                    <td className="py-1.5 text-right tabular-nums">{yen(b?.sales ?? 0)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{yen(b?.amount ?? 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-neutral-500">
            キャスト個別商品は商品のキャストに、それ以外は購入時に選ばれた「ご案内キャスト」に帰属します。バック率・額は販売時の設定で計算します。
          </p>
        </div>
      </section>

      {/* 受け渡し待ち */}
      {toFulfill.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">受け渡し待ち(事前物販)</h2>
          <div className="space-y-1">
            {toFulfill.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm">
                <span>
                  <span className="font-mono text-neutral-400">{merchOrderNo(o.id)}</span> {o.buyer_name} 様 ／{" "}
                  {itemsLabel(o.tk_merch_order_items)}
                  {o.pickup_stage_id && <span className="text-neutral-500"> ／ 受取: {stageName.get(o.pickup_stage_id)}</span>}
                </span>
                <form action={adminFulfillMerchOrder.bind(null, eventId, o.id, false)}>
                  <button className="rounded-md bg-emerald-500 px-3 py-1 text-xs font-semibold text-black hover:bg-emerald-400">受け渡し済みにする</button>
                </form>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 商品 */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">商品</h2>
        {products.map((p) => (
          <ProductEditor key={p.id} eventId={eventId} p={p} casts={castList} />
        ))}
        <details className="rounded-lg border border-neutral-800 bg-neutral-900 p-4" open={products.length === 0}>
          <summary className="cursor-pointer font-medium">商品を追加</summary>
          <form action={createMerchProduct.bind(null, eventId)} className="mt-3 space-y-3">
            <ProductFields casts={castList} />
            <button className="rounded-md bg-amber-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-amber-400">追加</button>
          </form>
        </details>
      </section>

      {/* 注文一覧 */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">注文一覧</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-neutral-400">
              <tr className="border-b border-neutral-800">
                <th className="py-1.5">日時</th>
                <th className="py-1.5">番号</th>
                <th className="py-1.5">区分</th>
                <th className="py-1.5">購入者 / 扱い</th>
                <th className="py-1.5">内容</th>
                <th className="py-1.5 text-right">金額</th>
                <th className="py-1.5 pl-4">状態</th>
                <th className="py-1.5" />
              </tr>
            </thead>
            <tbody>
              {orders.slice(0, 200).map((o) => (
                <tr key={o.id} className={`border-b border-neutral-900 align-top ${o.status === "cancelled" ? "text-neutral-500" : ""}`}>
                  <td className="py-1.5 whitespace-nowrap">{fmtDateTime(o.created_at)}</td>
                  <td className="py-1.5 font-mono text-xs">{merchOrderNo(o.id)}</td>
                  <td className="py-1.5 whitespace-nowrap">{MERCH_CHANNEL_LABEL[o.channel]}</td>
                  <td className="py-1.5">
                    {o.buyer_name || "—"}
                    <span className="block text-xs text-neutral-500">{o.cast_id ? castName.get(o.cast_id) : "一般"}</span>
                  </td>
                  <td className="py-1.5 text-xs">{itemsLabel(o.tk_merch_order_items)}</td>
                  <td className="py-1.5 text-right tabular-nums">{yen(o.total)}</td>
                  <td className="py-1.5 pl-4 text-xs whitespace-nowrap">
                    <OrderStatus o={o} />
                  </td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {o.status === "active" && o.channel === "online" && o.payment_status === "paid" && o.fulfillment_status === "fulfilled" && (
                      <form action={adminFulfillMerchOrder.bind(null, eventId, o.id, true)} className="inline">
                        <button className="mr-2 text-xs text-neutral-400 hover:underline">受渡を戻す</button>
                      </form>
                    )}
                    {o.status === "active" && (
                      <form action={adminCancelMerchOrder.bind(null, eventId, o.id)} className="inline">
                        <ConfirmSubmit
                          message={
                            o.payment_status === "paid"
                              ? `この注文を取り消して${yen(o.total)}を返金します(${o.provider === "stripe" ? "Stripeで自動返金" : "現金でお返しください"})。在庫は戻ります。よろしいですか?`
                              : "この注文を取り消します。在庫は戻ります。よろしいですか?"
                          }
                          className="text-xs text-red-400 hover:underline"
                        >
                          取消
                        </ConfirmSubmit>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-3 text-neutral-500">注文はまだありません</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
      <p className="text-sm text-neutral-400">{label}</p>
      <p className={`text-xl font-bold ${strong ? "text-amber-400" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-neutral-500">{sub}</p>}
    </div>
  );
}

function OrderStatus({ o }: { o: Awaited<ReturnType<typeof loadMerchOrders>>[number] }) {
  if (o.status === "cancelled") {
    if (o.cancel_reason === "expired") return <span>期限切れ</span>;
    return <span>取消{o.refund_amount > 0 ? `(返金 ${yen(o.refund_amount)})` : ""}</span>;
  }
  if (o.payment_status === "pending") return <span className="text-yellow-400">決済待ち</span>;
  if (o.channel === "online") {
    return o.fulfillment_status === "fulfilled" ? (
      <span className="text-emerald-400">受渡済</span>
    ) : (
      <span className="text-sky-300">支払済・未受渡</span>
    );
  }
  return <span className="text-emerald-400">販売済</span>;
}

function ProductFields({ casts, p }: { casts: { id: string; name: string }[]; p?: MerchProduct }) {
  const backValue =
    p?.back_type === "rate" ? String(Math.round(Number(p.back_rate ?? 0) * 10000) / 100) : p?.back_type === "fixed" ? String(p.back_amount ?? "") : "";
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <input name="name" required defaultValue={p?.name} placeholder="商品名(例: パンフレット)" className={inputCls} />
      <input name="price" required inputMode="numeric" defaultValue={p?.price} placeholder="価格(円)" className={inputCls} />
      <input
        name="stock"
        inputMode="numeric"
        defaultValue={p?.stock ?? ""}
        placeholder="在庫数(空欄 = 在庫管理しない)"
        className={inputCls}
      />
      {p && <input type="hidden" name="stock_prev" value={p.stock ?? ""} />}
      <input
        name="max_per_order"
        inputMode="numeric"
        defaultValue={p?.max_per_order ?? 10}
        placeholder="1回の購入上限"
        className={inputCls}
      />
      <select name="cast_id" defaultValue={p?.cast_id ?? ""} className={inputCls}>
        <option value="">共通商品(バックはご案内キャストへ)</option>
        {casts.map((c) => (
          <option key={c.id} value={c.id}>
            キャスト個別商品: {c.name}
          </option>
        ))}
      </select>
      <div className="flex gap-2">
        <select name="back_type" defaultValue={p?.back_type ?? "none"} className={`${inputCls} shrink-0`}>
          {(["none", "rate", "fixed"] as const).map((t) => (
            <option key={t} value={t}>
              {MERCH_BACK_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        <input
          name="back_value"
          inputMode="decimal"
          defaultValue={backValue}
          placeholder="率(%)または1点の額(円)"
          className={`${inputCls} w-full`}
        />
      </div>
      <textarea
        name="description"
        defaultValue={p?.description}
        placeholder="説明(サイズ・仕様など・任意)"
        rows={2}
        className={`${inputCls} sm:col-span-2`}
      />
      <div className="flex flex-wrap items-center gap-4 text-sm text-neutral-300 sm:col-span-2">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" name="channel_online" defaultChecked={p ? p.channels.includes("online") : true} /> 事前物販(オンライン)
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" name="channel_door" defaultChecked={p ? p.channels.includes("door") : true} /> 当日物販(受付レジ)
        </label>
        {p && (
          <label className="flex items-center gap-1.5">
            <input type="checkbox" name="is_active" defaultChecked={p.is_active} /> 販売中
          </label>
        )}
      </div>
    </div>
  );
}

function ProductEditor({ eventId, p, casts }: { eventId: string; p: MerchProduct; casts: { id: string; name: string }[] }) {
  const castName = p.cast_id ? casts.find((c) => c.id === p.cast_id)?.name : null;
  return (
    <details className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-4">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          {p.name}
          {castName && <span className="ml-2 text-xs text-neutral-400">{castName}</span>}
          {!p.is_active && <span className="ml-2 rounded-full border border-neutral-700 px-2 text-xs text-neutral-400">停止中</span>}
        </span>
        <span className="text-sm text-neutral-400">
          {yen(p.price)} ／ 在庫 {p.stock ?? "管理なし"} ／ {describeBackRule(p)} ／{" "}
          {p.channels.map((c) => MERCH_CHANNEL_LABEL[c]).join("・")}
        </span>
      </summary>
      <form action={updateMerchProduct.bind(null, eventId, p.id)} className="mt-3 space-y-3">
        <ProductFields casts={casts} p={p} />
        <p className="text-xs text-neutral-500">
          バック設定・価格の変更はこれからの販売に適用されます(販売済みの分は販売時の設定で計算)。
        </p>
        <button className="rounded-md border border-neutral-600 px-3 py-1 text-sm hover:border-neutral-400">保存</button>
      </form>
      <form action={deleteMerchProduct.bind(null, eventId, p.id)} className="mt-2 text-right">
        <ConfirmSubmit
          message={`「${p.name}」を削除しますか?(販売実績がある場合は販売停止になります)`}
          className="text-xs text-red-400 hover:underline"
        >
          削除
        </ConfirmSubmit>
      </form>
    </details>
  );
}
