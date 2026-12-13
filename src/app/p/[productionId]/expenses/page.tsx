import Link from "next/link";
import { requireProductionAdmin } from "@/lib/pay/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLAIM_STATUS_CLS, CLAIM_STATUS_LABEL, type ClaimStatus } from "@/lib/pay/budget";
import { yen, fmtDate, fmtDateTime } from "@/lib/format";
import ProductionHeader from "@/components/ProductionHeader";
import { approveClaim, markClaimReimbursed, rejectClaim, revertClaimApproval } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "経費の承認" };

const TABS: { key: ClaimStatus | "all"; label: string }[] = [
  { key: "pending", label: "承認待ち" },
  { key: "approved", label: "支払い待ち" },
  { key: "reimbursed", label: "精算済み" },
  { key: "rejected", label: "却下" },
  { key: "all", label: "すべて" },
];

const inputCls = "rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-sm";

// 公演の経費申請の審査(主催)。承認した経費は予算・収支の支出実績に自動で計上する
export default async function ProductionExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ productionId: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { productionId } = await params;
  const { production } = await requireProductionAdmin(productionId, `/p/${productionId}/expenses`);
  const sp = await searchParams;
  const status = (TABS.some((t) => t.key === sp.status) ? sp.status : "pending") as ClaimStatus | "all";

  const admin = supabaseAdmin();
  let q = admin
    .from("py_expense_claims")
    .select("*")
    .eq("production_id", productionId)
    .order("created_at", { ascending: status === "pending" })
    .limit(300);
  if (status !== "all") q = q.eq("status", status);

  const [{ data: claims }, { data: openClaims }, { data: budgetItems }, { data: settlements }] = await Promise.all([
    q,
    admin.from("py_expense_claims").select("status, amount, claimant_name, claimant_profile_id").eq("production_id", productionId).in("status", ["pending", "approved"]),
    admin.from("py_budget_items").select("id, category, name").eq("production_id", productionId).eq("kind", "expense").order("sort_order"),
    admin.from("py_settlements").select("claim_ids, status").eq("production_id", productionId),
  ]);
  const list = claims ?? [];
  const items = budgetItems ?? [];
  const inSettlement = new Set((settlements ?? []).filter((s) => s.status === "confirmed").flatMap((s) => s.claim_ids as string[]));

  const pending = (openClaims ?? []).filter((c) => c.status === "pending");
  // 支払い待ち(承認済み・未払い)を人別に集計 → 支払い作業用
  const owed = new Map<string, { name: string; amount: number; count: number }>();
  for (const c of (openClaims ?? []).filter((c) => c.status === "approved")) {
    const o = owed.get(c.claimant_profile_id) ?? { name: c.claimant_name, amount: 0, count: 0 };
    o.amount += c.amount;
    o.count += 1;
    owed.set(c.claimant_profile_id, o);
  }

  return (
    <div className="space-y-8">
      <ProductionHeader production={production} active="expenses" pendingClaims={pending.length} />

      <p className="text-sm text-muted">
        座組のメンバーからの経費申請を承認・却下します。承認した経費は予算・収支の支出実績に自動で計上されます。支払いは、まとめて
        <Link href={`/p/${productionId}/settlement`} className="mx-1 text-accent-text hover:underline">座組精算</Link>
        の精算書に含めるか、ここで個別に「精算済み」にします。
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-sm text-muted">承認待ち</p>
          <p className="text-2xl font-bold">
            {pending.length}件 <span className="text-base font-normal text-fg-2">{yen(pending.reduce((s, c) => s + c.amount, 0))}</span>
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-sm text-muted">支払い待ち(承認済み・未払い)</p>
          {owed.size === 0 && <p className="text-sm text-dim">なし</p>}
          {[...owed.entries()].map(([pid, o]) => (
            <p key={pid} className="text-sm">
              {o.name}: <span className="font-semibold">{yen(o.amount)}</span>
              <span className="text-muted">({o.count}件)</span>
            </p>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/p/${productionId}/expenses?status=${t.key}`}
            className={`rounded-full border px-3 py-1 text-sm ${status === t.key ? "border-accent bg-accent-soft font-medium text-accent-text" : "border-line-strong bg-surface text-fg-2 hover:bg-surface-2"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {list.length === 0 && <p className="text-sm text-muted">該当する申請はありません。</p>}

      <div className="space-y-3">
        {list.map((c) => {
          const suggested = c.budget_item_id ?? items.find((b) => b.category === c.category)?.id ?? "";
          const st = c.status as ClaimStatus;
          const locked = inSettlement.has(c.id);
          return (
            <div key={c.id} className="rounded-xl border border-line bg-surface p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-base font-medium">
                    {yen(c.amount)} <span className="text-fg-2">{c.description}</span>
                  </p>
                  <p className="mt-0.5 text-muted">
                    {c.claimant_name} ／ {c.category} ／ {fmtDate(c.spent_on)} 支払
                    {c.payee && ` ／ ${c.payee}`}
                  </p>
                  <p className="mt-0.5 text-xs text-dim">
                    申請 {fmtDateTime(c.created_at)}
                    {c.reviewed_at && ` ／ 審査 ${fmtDateTime(c.reviewed_at)}`}
                    {c.reimbursed_at && ` ／ 精算 ${fmtDateTime(c.reimbursed_at)}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {c.receipt_path ? (
                    <a href={`/expenses/receipt/${c.id}`} target="_blank" rel="noreferrer" className="text-accent-text hover:underline">
                      領収書を表示
                    </a>
                  ) : (
                    <span className="text-xs text-dim">領収書なし</span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${CLAIM_STATUS_CLS[st]}`}>{CLAIM_STATUS_LABEL[st]}</span>
                </div>
              </div>

              {c.review_comment && <p className="mt-2 rounded-lg bg-surface-2 px-2 py-1 text-xs text-fg-2">コメント: {c.review_comment}</p>}

              {st === "pending" && (
                <div className="mt-3 grid gap-3 border-t border-line pt-3 lg:grid-cols-2">
                  <form action={approveClaim.bind(null, productionId, c.id)} className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <select name="budget_item_id" defaultValue={suggested} className={`${inputCls} min-w-0 flex-1`}>
                        <option value="">予算項目に紐づけない(予算外)</option>
                        {items.map((b) => (
                          <option key={b.id} value={b.id}>{b.category} / {b.name}</option>
                        ))}
                      </select>
                      <input name="comment" placeholder="コメント(任意)" className={`${inputCls} min-w-0 flex-1`} />
                    </div>
                    <button className="rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-700">承認</button>
                  </form>
                  <form action={rejectClaim.bind(null, productionId, c.id)} className="space-y-2">
                    <input name="comment" required placeholder="却下の理由(必須・申請者に表示されます)" className={`${inputCls} w-full`} />
                    <button className="rounded-lg border border-red-300 px-4 py-1.5 font-semibold text-red-700 hover:bg-red-50">却下</button>
                  </form>
                </div>
              )}
              {st === "approved" && (
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
                  {locked ? (
                    <p className="text-xs text-muted">確定済みの精算書に含まれています。座組精算で精算完了にすると精算済みになります。</p>
                  ) : (
                    <>
                      <form action={markClaimReimbursed.bind(null, productionId, c.id)}>
                        <button className="rounded-lg bg-accent px-4 py-1.5 font-semibold text-accent-ink hover:bg-accent-hover">精算済みにする(支払い完了)</button>
                      </form>
                      <form action={revertClaimApproval.bind(null, productionId, c.id)}>
                        <button className="rounded-lg border border-line-strong px-4 py-1.5 text-fg-2 hover:bg-surface-2">承認を取り消す</button>
                      </form>
                    </>
                  )}
                </div>
              )}
              {st === "rejected" && (
                <div className="mt-3 border-t border-line pt-3">
                  <form action={revertClaimApproval.bind(null, productionId, c.id)}>
                    <button className="text-xs text-muted hover:underline">承認待ちに戻す</button>
                  </form>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
