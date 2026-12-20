import Link from "next/link";
import { requireProductionAdmin } from "@/lib/pay/access";
import { listLinkableTicketEvents, loadProductionBudget, ticketEventName } from "@/lib/pay/budget-server";
import ProductionHeader from "@/components/ProductionHeader";
import {
  AUTO_SOURCE_LABEL,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  KIND_LABEL,
  type BudgetKind,
  type BudgetLine,
} from "@/lib/pay/budget";
import { yen, fmtDate, todayJst } from "@/lib/format";
import {
  addActualEntry,
  applyBudgetTemplate,
  createBudgetItem,
  deleteActualEntry,
  deleteBudgetItem,
  linkTicketEvent,
  updateBudgetItem,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "予算・収支" };

const inputCls = "rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm";
const signed = (n: number) => (n > 0 ? `+${yen(n)}` : n < 0 ? `−${yen(-n)}` : yen(0));
const balanceCls = (n: number) => (n > 0 ? "text-emerald-700" : n < 0 ? "text-red-700" : "text-fg");

// 予算に対する実績の進捗バー。数値ラベルを併記し、色だけに意味を持たせない
function Meter({ line }: { line: BudgetLine }) {
  if (line.budget <= 0) return <span className="text-xs text-dim">—</span>;
  const ratio = line.actual / line.budget;
  const over = line.kind === "expense" && ratio > 1;
  const color = over ? "bg-red-500" : line.kind === "income" ? "bg-emerald-500" : "bg-amber-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
      </div>
      <span className={`text-xs tabular-nums ${over ? "text-red-700" : "text-muted"}`}>
        {Math.round(ratio * 100)}%{over && " 超過"}
      </span>
    </div>
  );
}

// 公演の予算・収支(主催)
export default async function ProductionBudgetPage({ params }: { params: Promise<{ productionId: string }> }) {
  const { productionId } = await params;
  const { production } = await requireProductionAdmin(productionId, `/p/${productionId}`);
  const [{ items, entries, pendingClaimCount, summary, ticketLinked }, linkable, linkedName] = await Promise.all([
    loadProductionBudget(production),
    listLinkableTicketEvents(production.org_id),
    ticketEventName(production.tk_event_id),
  ]);
  const itemById = new Map(items.map((i) => [i.id, i]));

  const renderSection = (kind: BudgetKind) => {
    const lines = summary.lines.filter((l) => l.kind === kind);
    const totals = kind === "income" ? summary.income : summary.expense;
    return (
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{KIND_LABEL[kind]}</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted">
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
                  <td colSpan={7} className="p-3 text-muted">項目がありません</td>
                </tr>
              )}
              {lines.map((l) => {
                const item = l.itemId ? itemById.get(l.itemId) : null;
                return (
                  <tr key={l.key} className="border-t border-line align-top">
                    <td className="p-2">
                      <span className="text-xs text-muted">{l.category}</span>
                      <br />
                      <span className={l.itemId ? "" : "text-amber-700"}>{l.name}</span>
                      {item?.unit_price != null && item.quantity != null && (
                        <span className="ml-1 text-xs text-muted">
                          ({yen(item.unit_price)} × {item.quantity.toLocaleString("ja-JP")})
                        </span>
                      )}
                      {l.autoSource && (
                        <span className="ml-1 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-sky-700">
                          {AUTO_SOURCE_LABEL[l.autoSource]}
                        </span>
                      )}
                      {l.isClosed && l.itemId && (
                        <span className="ml-1 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-fg-2">確定</span>
                      )}
                      {item?.note && <p className="text-xs text-muted">{item.note}</p>}
                    </td>
                    <td className="p-2 text-right tabular-nums">{yen(l.budget)}</td>
                    <td className="p-2 text-right tabular-nums">
                      {yen(l.actual)}
                      {l.autoActual > 0 && <p className="text-[10px] text-sky-700">うち連動 {yen(l.autoActual)}</p>}
                    </td>
                    <td className="p-2"><Meter line={l} /></td>
                    <td className={`p-2 text-right tabular-nums ${l.variance < 0 ? "text-red-700" : "text-fg-2"}`}>
                      {signed(l.variance)}
                    </td>
                    <td className="p-2 text-right font-medium tabular-nums">{yen(l.forecast)}</td>
                    <td className="p-2">
                      {item && (
                        <details className="text-xs">
                          <summary className="cursor-pointer text-accent-text">編集</summary>
                          <form action={updateBudgetItem.bind(null, productionId, item.id)} className="mt-2 grid w-64 gap-1.5">
                            <input name="name" defaultValue={item.name} required className={inputCls} />
                            <div className="flex gap-1.5">
                              <input name="unit_price" type="number" min={0} defaultValue={item.unit_price ?? ""} placeholder="単価" className={`${inputCls} w-1/2`} />
                              <input name="quantity" type="number" min={0} step="any" defaultValue={item.quantity ?? ""} placeholder="数量" className={`${inputCls} w-1/2`} />
                            </div>
                            <input name="amount" type="number" min={0} defaultValue={item.amount} placeholder="予算額(単価×数量が優先)" className={inputCls} />
                            <input name="note" defaultValue={item.note} placeholder="メモ" className={inputCls} />
                            <label className="flex items-center gap-2 text-fg-2">
                              <input type="checkbox" name="is_closed" defaultChecked={item.is_closed} />
                              確定済み(見込みに実績を採用)
                            </label>
                            <button className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-ink">保存</button>
                          </form>
                          <form action={deleteBudgetItem.bind(null, productionId, item.id)} className="mt-1">
                            <button className="text-red-700 hover:underline">この項目を削除</button>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t border-line-strong bg-surface-2 font-semibold">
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
          <p className="text-xs text-amber-700">
            ※ 支出の着地見込みには承認待ちの経費申請 {yen(summary.pendingClaims)} を含みます。
          </p>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-10">
      <ProductionHeader
        production={production}
        active="budget"
        pendingClaims={pendingClaimCount}
        actions={<a href={`/p/${productionId}/export`} className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 hover:bg-surface-2">CSV</a>}
      />

      {/* 収支サマリ */}
      <section className="space-y-3">
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-sm text-muted">収支の着地見込み</p>
          <p className={`text-3xl font-bold tabular-nums ${balanceCls(summary.balance.forecast)}`}>
            {signed(summary.balance.forecast)}
            <span className="ml-2 text-base font-normal">
              {summary.balance.forecast >= 0 ? "黒字見込み" : "赤字見込み"}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted">
            確定済みの項目は実績、それ以外は「予算と実績の大きい方」で見積もり、予算外の実績と承認待ちの経費を加えています。
          </p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted">
              <tr>
                <th className="p-2"></th>
                <th className="p-2 text-right">予算</th>
                <th className="p-2 text-right">実績(現時点)</th>
                <th className="p-2 text-right">着地見込み</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <tr className="border-t border-line">
                <td className="p-2">収入</td>
                <td className="p-2 text-right">{yen(summary.income.budget)}</td>
                <td className="p-2 text-right">{yen(summary.income.actual)}</td>
                <td className="p-2 text-right">{yen(summary.income.forecast)}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="p-2">支出</td>
                <td className="p-2 text-right">{yen(summary.expense.budget)}</td>
                <td className="p-2 text-right">{yen(summary.expense.actual)}</td>
                <td className="p-2 text-right">{yen(summary.expense.forecast)}</td>
              </tr>
              <tr className="border-t border-line-strong font-semibold">
                <td className="p-2">収支</td>
                <td className={`p-2 text-right ${balanceCls(summary.balance.budget)}`}>{signed(summary.balance.budget)}</td>
                <td className={`p-2 text-right ${balanceCls(summary.balance.actual)}`}>{signed(summary.balance.actual)}</td>
                <td className={`p-2 text-right ${balanceCls(summary.balance.forecast)}`}>{signed(summary.balance.forecast)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {summary.breakEven && (
          <p className="rounded-xl border border-line bg-surface p-3 text-sm text-fg-2">
            損益分岐点(予算ベース): 単価 {yen(summary.breakEven.unitPrice)} で
            <span className="mx-1 font-semibold text-accent-text">{summary.breakEven.requiredQty.toLocaleString("ja-JP")}枚</span>
            の販売が必要
            {summary.breakEven.plannedQty != null && summary.breakEven.plannedQty > 0 && (
              <>(想定動員 {summary.breakEven.plannedQty.toLocaleString("ja-JP")}枚)</>
            )}
            <span className="block text-xs text-muted">
              ※ チケット収入以外の収入予算を差し引いた支出予算 ÷ 単価。チケットバック等の変動費も予算額で計算しています。
            </span>
          </p>
        )}
      </section>

      {items.length === 0 && (
        <section className="rounded-lg border border-dashed border-line-strong p-5 text-sm">
          <p className="font-medium">まだ予算項目がありません</p>
          <p className="mt-1 text-muted">
            劇場費・稽古場費・出演料・美術・照明・音響・宣伝などのよくある費目をまとめて作れます。チケット売上とチケットバックの項目は、ZAGUMIチケットの公演に紐づけると実績が自動で入ります。
          </p>
          <form action={applyBudgetTemplate.bind(null, productionId)} className="mt-3">
            <button className="rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink hover:bg-accent-hover">
              演劇公演テンプレートから作成
            </button>
          </form>
        </section>
      )}

      {renderSection("income")}
      {renderSection("expense")}

      {/* ZAGUMIチケットとの連動 */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">ZAGUMIチケットとの連動</h2>
        <div className="rounded-xl border border-line bg-surface p-4 text-sm">
          {ticketLinked ? (
            <p>
              チケットの公演「<span className="font-medium">{linkedName ?? "(見つかりません)"}</span>」と連動しています。確定したチケット売上とチケットバックが実績に入り、座組精算ではキャストごとのチケットバックとキャスト代払いの相殺を計算します。
            </p>
          ) : (
            <p className="text-muted">
              チケットの公演に紐づけていません。ZAGUMIチケットで販売している場合は紐づけると、チケット売上とチケットバックが自動で連動します。
            </p>
          )}
          {linkable.length > 0 || ticketLinked ? (
            <form action={linkTicketEvent.bind(null, productionId)} className="mt-3 flex flex-wrap gap-2">
              <select name="tk_event_id" defaultValue={production.tk_event_id ?? ""} className={inputCls}>
                <option value="">紐づけない</option>
                {linkable.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
              <button className="rounded-lg border border-line-strong px-3 py-1.5 hover:bg-surface-2">保存</button>
            </form>
          ) : (
            <p className="mt-2 text-xs text-dim">この座組で販売しているチケットの公演はまだありません。</p>
          )}
        </div>
      </section>

      {/* 予算項目の追加 */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">予算項目を追加</h2>
        <form action={createBudgetItem.bind(null, productionId)} className="rounded-xl border border-line bg-surface p-4">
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
              <option value="cast_guarantee">実績をチケットバックと連動(支出)</option>
              <option value="merch_sales">実績を物販売上と連動(収入)</option>
              <option value="merch_back">実績を物販バックと連動(支出)</option>
            </select>
            <input name="note" placeholder="メモ(任意)" className={`${inputCls} sm:col-span-2`} />
          </div>
          <button className="mt-3 rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover">追加</button>
        </form>
      </section>

      {/* 実績の入力 */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">実績(入出金)を記録</h2>
        <form action={addActualEntry.bind(null, productionId)} className="rounded-xl border border-line bg-surface p-4">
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
          <button className="mt-3 rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover">記録</button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted">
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
                  <td colSpan={6} className="p-3 text-muted">
                    記録した実績はありません(チケット売上とチケットバックは自動で連動するため、ここには表示しません)
                  </td>
                </tr>
              )}
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="p-2 text-muted">{fmtDate(e.occurred_on)}</td>
                  <td className={`p-2 ${e.kind === "income" ? "text-emerald-700" : "text-fg-2"}`}>{KIND_LABEL[e.kind]}</td>
                  <td className="p-2">
                    {e.category}
                    <span className="text-muted"> / {e.budget_item_id ? itemById.get(e.budget_item_id)?.name : "予算外"}</span>
                  </td>
                  <td className="p-2">
                    {e.description}
                    {e.counterparty && <span className="text-muted">({e.counterparty})</span>}
                  </td>
                  <td className="p-2 text-right tabular-nums">{yen(e.amount)}</td>
                  <td className="p-2 text-right">
                    {e.expense_claim_id ? (
                      <Link href={`/p/${productionId}/expenses?status=all`} className="text-xs text-muted hover:underline">経費精算</Link>
                    ) : (
                      <form action={deleteActualEntry.bind(null, productionId, e.id)}>
                        <button className="text-xs text-red-700 hover:underline">削除</button>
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
