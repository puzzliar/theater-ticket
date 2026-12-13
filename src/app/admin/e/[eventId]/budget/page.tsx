import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadEventBudget } from "@/lib/budget-server";
import {
  AUTO_SOURCE_LABEL,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  KIND_LABEL,
  type BudgetKind,
  type BudgetLine,
} from "@/lib/budget";
import { yen, fmtDate, todayJst } from "@/lib/format";
import {
  addActualEntry,
  applyBudgetTemplate,
  createBudgetItem,
  deleteActualEntry,
  deleteBudgetItem,
  updateBudgetItem,
} from "../../../budget-actions";

export const dynamic = "force-dynamic";

const inputCls = "rounded-md border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm";
const signed = (n: number) => (n > 0 ? `+${yen(n)}` : n < 0 ? `−${yen(-n)}` : yen(0));
const balanceCls = (n: number) => (n > 0 ? "text-emerald-400" : n < 0 ? "text-red-400" : "text-neutral-200");

// 予算に対する実績の進捗バー。数値ラベルを併記し、色だけに意味を持たせない
function Meter({ line }: { line: BudgetLine }) {
  if (line.budget <= 0) return <span className="text-xs text-neutral-600">—</span>;
  const ratio = line.actual / line.budget;
  const over = line.kind === "expense" && ratio > 1;
  const color = over ? "bg-red-500" : line.kind === "income" ? "bg-emerald-500" : "bg-amber-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-neutral-800" aria-hidden>
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
      </div>
      <span className={`text-xs tabular-nums ${over ? "text-red-400" : "text-neutral-400"}`}>
        {Math.round(ratio * 100)}%{over && " 超過"}
      </span>
    </div>
  );
}

export default async function EventBudgetPage({ params }: { params: Promise<{ eventId: string }> }) {
  const user = await getAppUser();
  if (!user || user.role !== "admin") redirect("/login");
  const { eventId } = await params;

  const { data: event } = await supabaseAdmin().from("tk_events").select("id, name, venue_name").eq("id", eventId).maybeSingle();
  if (!event) notFound();

  const { items, entries, pendingClaimCount, summary } = await loadEventBudget(eventId);
  const itemById = new Map(items.map((i) => [i.id, i]));

  const renderSection = (kind: BudgetKind) => {
    const lines = summary.lines.filter((l) => l.kind === kind);
    const totals = kind === "income" ? summary.income : summary.expense;
    return (
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{KIND_LABEL[kind]}</h2>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
              <tr>
                <th className="p-2">費目 / 項目</th>
                <th className="p-2 text-right">予算</th>
                <th className="p-2 text-right">実績</th>
                <th className="p-2">消化</th>
                <th className="p-2 text-right">{kind === "income" ? "予算差" : "残予算"}</th>
                <th className="p-2 text-right">着地見込み</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-3 text-neutral-500">項目がありません</td>
                </tr>
              )}
              {lines.map((l) => {
                const item = l.itemId ? itemById.get(l.itemId) : null;
                return (
                  <tr key={l.key} className="border-t border-neutral-800 align-top">
                    <td className="p-2">
                      <span className="text-xs text-neutral-500">{l.category}</span>
                      <br />
                      <span className={l.itemId ? "" : "text-yellow-400"}>{l.name}</span>
                      {item?.unit_price != null && item.quantity != null && (
                        <span className="ml-1 text-xs text-neutral-500">
                          ({yen(item.unit_price)} × {item.quantity.toLocaleString("ja-JP")})
                        </span>
                      )}
                      {l.autoSource && (
                        <span className="ml-1 rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-sky-300">
                          {AUTO_SOURCE_LABEL[l.autoSource]}
                        </span>
                      )}
                      {l.isClosed && l.itemId && (
                        <span className="ml-1 rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-300">確定</span>
                      )}
                      {item?.note && <p className="text-xs text-neutral-500">{item.note}</p>}
                    </td>
                    <td className="p-2 text-right tabular-nums">{yen(l.budget)}</td>
                    <td className="p-2 text-right tabular-nums">
                      {yen(l.actual)}
                      {l.autoActual > 0 && <p className="text-[10px] text-sky-300">うち連動 {yen(l.autoActual)}</p>}
                    </td>
                    <td className="p-2"><Meter line={l} /></td>
                    <td className={`p-2 text-right tabular-nums ${l.variance < 0 ? "text-red-400" : "text-neutral-300"}`}>
                      {signed(l.variance)}
                    </td>
                    <td className="p-2 text-right font-medium tabular-nums">{yen(l.forecast)}</td>
                    <td className="p-2">
                      {item && (
                        <details className="text-xs">
                          <summary className="cursor-pointer text-amber-400">編集</summary>
                          <form action={updateBudgetItem.bind(null, eventId, item.id)} className="mt-2 grid w-64 gap-1.5">
                            <input name="name" defaultValue={item.name} required className={inputCls} />
                            <div className="flex gap-1.5">
                              <input name="unit_price" type="number" min={0} defaultValue={item.unit_price ?? ""} placeholder="単価" className={`${inputCls} w-1/2`} />
                              <input name="quantity" type="number" min={0} step="any" defaultValue={item.quantity ?? ""} placeholder="数量" className={`${inputCls} w-1/2`} />
                            </div>
                            <input name="amount" type="number" min={0} defaultValue={item.amount} placeholder="予算額(単価×数量が優先)" className={inputCls} />
                            <input name="note" defaultValue={item.note} placeholder="メモ" className={inputCls} />
                            <label className="flex items-center gap-2 text-neutral-300">
                              <input type="checkbox" name="is_closed" defaultChecked={item.is_closed} />
                              確定済み(見込みに実績を採用)
                            </label>
                            <button className="rounded-md bg-amber-500 px-3 py-1.5 font-semibold text-black">保存</button>
                          </form>
                          <form action={deleteBudgetItem.bind(null, eventId, item.id)} className="mt-1">
                            <button className="text-red-400 hover:underline">この項目を削除</button>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t border-neutral-700 bg-neutral-900 font-semibold">
                <td className="p-2">{KIND_LABEL[kind]}合計</td>
                <td className="p-2 text-right tabular-nums">{yen(totals.budget)}</td>
                <td className="p-2 text-right tabular-nums">{yen(totals.actual)}</td>
                <td className="p-2"></td>
                <td className="p-2"></td>
                <td className="p-2 text-right tabular-nums">{yen(totals.forecast)}</td>
                <td className="p-2"></td>
              </tr>
            </tbody>
          </table>
        </div>
        {kind === "expense" && summary.pendingClaims > 0 && (
          <p className="text-xs text-yellow-400">
            ※ 支出の着地見込みには承認待ちの経費申請 {yen(summary.pendingClaims)} を含みます。
          </p>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-500">
            <Link href={`/admin/e/${eventId}`} className="hover:text-neutral-300">← {event.name}</Link>
          </p>
          <h1 className="text-2xl font-bold">予算・収支管理</h1>
          <p className="text-sm text-neutral-400">{event.name}{event.venue_name && ` ／ ${event.venue_name}`}</p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href={`/admin/expenses?event=${eventId}`} className="rounded-md border border-neutral-700 px-3 py-1.5 hover:border-neutral-500">
            経費精算{pendingClaimCount > 0 && <span className="ml-1 text-yellow-400">承認待ち {pendingClaimCount}件</span>}
          </Link>
          <a href={`/admin/e/${eventId}/budget/export`} className="rounded-md border border-neutral-700 px-3 py-1.5 hover:border-neutral-500">
            CSV
          </a>
        </div>
      </div>

      {/* 収支サマリ */}
      <section className="space-y-3">
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
          <p className="text-sm text-neutral-400">収支の着地見込み</p>
          <p className={`text-3xl font-bold tabular-nums ${balanceCls(summary.balance.forecast)}`}>
            {signed(summary.balance.forecast)}
            <span className="ml-2 text-base font-normal">
              {summary.balance.forecast >= 0 ? "黒字見込み" : "赤字見込み"}
            </span>
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            確定済みの項目は実績、それ以外は「予算と実績の大きい方」で見積もり、予算外の実績と承認待ちの経費を加えています。
          </p>
        </div>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="w-full text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
              <tr>
                <th className="p-2"></th>
                <th className="p-2 text-right">予算</th>
                <th className="p-2 text-right">実績(現時点)</th>
                <th className="p-2 text-right">着地見込み</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <tr className="border-t border-neutral-800">
                <td className="p-2">収入</td>
                <td className="p-2 text-right">{yen(summary.income.budget)}</td>
                <td className="p-2 text-right">{yen(summary.income.actual)}</td>
                <td className="p-2 text-right">{yen(summary.income.forecast)}</td>
              </tr>
              <tr className="border-t border-neutral-800">
                <td className="p-2">支出</td>
                <td className="p-2 text-right">{yen(summary.expense.budget)}</td>
                <td className="p-2 text-right">{yen(summary.expense.actual)}</td>
                <td className="p-2 text-right">{yen(summary.expense.forecast)}</td>
              </tr>
              <tr className="border-t border-neutral-700 font-semibold">
                <td className="p-2">収支</td>
                <td className={`p-2 text-right ${balanceCls(summary.balance.budget)}`}>{signed(summary.balance.budget)}</td>
                <td className={`p-2 text-right ${balanceCls(summary.balance.actual)}`}>{signed(summary.balance.actual)}</td>
                <td className={`p-2 text-right ${balanceCls(summary.balance.forecast)}`}>{signed(summary.balance.forecast)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {summary.breakEven && (
          <p className="rounded-lg border border-neutral-800 bg-neutral-900 p-3 text-sm text-neutral-300">
            損益分岐点(予算ベース): 単価 {yen(summary.breakEven.unitPrice)} で
            <span className="mx-1 font-semibold text-amber-400">{summary.breakEven.requiredQty.toLocaleString("ja-JP")}枚</span>
            の販売が必要
            {summary.breakEven.plannedQty != null && summary.breakEven.plannedQty > 0 && (
              <>(想定動員 {summary.breakEven.plannedQty.toLocaleString("ja-JP")}枚)</>
            )}
            <span className="block text-xs text-neutral-500">
              ※ チケット収入以外の収入予算を差し引いた支出予算 ÷ 単価。チケットバック等の変動費も予算額で計算しています。
            </span>
          </p>
        )}
      </section>

      {items.length === 0 && (
        <section className="rounded-lg border border-dashed border-neutral-700 p-5 text-sm">
          <p className="font-medium">まだ予算項目がありません</p>
          <p className="mt-1 text-neutral-400">
            劇場費・稽古場費・出演料・美術・照明・音響・宣伝などの典型的な費目をまとめて作成できます。チケット収入とキャストギャラはチケット販売と自動連動します。
          </p>
          <form action={applyBudgetTemplate.bind(null, eventId)} className="mt-3">
            <button className="rounded-md bg-amber-500 px-4 py-2 font-semibold text-black hover:bg-amber-400">
              演劇公演テンプレートから作成
            </button>
          </form>
        </section>
      )}

      {renderSection("income")}
      {renderSection("expense")}

      {/* 予算項目の追加 */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">予算項目を追加</h2>
        <form action={createBudgetItem.bind(null, eventId)} className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <select name="kind" className={inputCls} defaultValue="expense">
              <option value="expense">支出</option>
              <option value="income">収入</option>
            </select>
            <select name="category" className={inputCls} required defaultValue="">
              <option value="" disabled>費目を選択</option>
              <optgroup label="支出">
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </optgroup>
              <optgroup label="収入">
                {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </optgroup>
            </select>
            <input name="name" placeholder="項目名(例: 劇場使用料 4日間)" className={inputCls} />
            <input name="unit_price" type="number" min={0} placeholder="単価(任意)" className={inputCls} />
            <input name="quantity" type="number" min={0} step="any" placeholder="数量(任意・想定動員など)" className={inputCls} />
            <input name="amount" type="number" min={0} placeholder="予算額(単価×数量を入れた場合は不要)" className={inputCls} />
            <select name="auto_source" className={inputCls} defaultValue="">
              <option value="">実績は手入力</option>
              <option value="ticket_sales">実績をチケット売上と連動(収入)</option>
              <option value="cast_guarantee">実績をキャストギャラ見込みと連動(支出)</option>
              <option value="merch_sales">実績を物販売上と連動(収入)</option>
              <option value="merch_back">実績を物販バックと連動(支出)</option>
            </select>
            <input name="note" placeholder="メモ(任意)" className={`${inputCls} sm:col-span-2`} />
          </div>
          <button className="mt-3 rounded-md bg-amber-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-amber-400">追加</button>
        </form>
      </section>

      {/* 実績の入力 */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">実績(入出金)を記録</h2>
        <form action={addActualEntry.bind(null, eventId)} className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <select name="budget_item_id" className={`${inputCls} sm:col-span-3`} defaultValue="">
              <option value="">予算項目を選択(予算外の場合は下で収入/支出と費目を指定)</option>
              {(["expense", "income"] as const).map((k) => (
                <optgroup key={k} label={KIND_LABEL[k]}>
                  {items.filter((i) => i.kind === k).map((i) => (
                    <option key={i.id} value={i.id}>{i.category} / {i.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <select name="kind" className={inputCls} defaultValue="expense">
              <option value="expense">支出(予算外のとき)</option>
              <option value="income">収入(予算外のとき)</option>
            </select>
            <select name="category" className={inputCls} defaultValue="">
              <option value="">費目(予算外のとき)</option>
              <optgroup label="支出">
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </optgroup>
              <optgroup label="収入">
                {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </optgroup>
            </select>
            <input name="occurred_on" type="date" defaultValue={todayJst()} required className={inputCls} />
            <input name="amount" type="number" min={1} required placeholder="金額(円)" className={inputCls} />
            <input name="description" placeholder="内容(例: 劇場費 残金支払い)" className={inputCls} />
            <input name="counterparty" placeholder="取引先(任意)" className={inputCls} />
          </div>
          <button className="mt-3 rounded-md bg-amber-500 px-4 py-1.5 text-sm font-semibold text-black hover:bg-amber-400">記録</button>
        </form>

        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-neutral-900 text-left text-xs text-neutral-400">
              <tr>
                <th className="p-2">日付</th>
                <th className="p-2">区分</th>
                <th className="p-2">費目 / 項目</th>
                <th className="p-2">内容</th>
                <th className="p-2 text-right">金額</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-3 text-neutral-500">
                    記録された実績はありません(チケット売上・キャストギャラは自動連動のためここには表示されません)
                  </td>
                </tr>
              )}
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-neutral-800">
                  <td className="p-2 text-neutral-400">{fmtDate(e.occurred_on)}</td>
                  <td className={`p-2 ${e.kind === "income" ? "text-emerald-400" : "text-neutral-300"}`}>{KIND_LABEL[e.kind]}</td>
                  <td className="p-2">
                    {e.category}
                    <span className="text-neutral-500"> / {e.budget_item_id ? itemById.get(e.budget_item_id)?.name : "予算外"}</span>
                  </td>
                  <td className="p-2">
                    {e.description}
                    {e.counterparty && <span className="text-neutral-500">({e.counterparty})</span>}
                  </td>
                  <td className="p-2 text-right tabular-nums">{yen(e.amount)}</td>
                  <td className="p-2 text-right">
                    {e.expense_claim_id ? (
                      <Link href="/admin/expenses?status=all" className="text-xs text-neutral-500 hover:underline">経費精算</Link>
                    ) : (
                      <form action={deleteActualEntry.bind(null, eventId, e.id)}>
                        <button className="text-xs text-red-400 hover:underline">削除</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
