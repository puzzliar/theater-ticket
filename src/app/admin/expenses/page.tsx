import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLAIM_STATUS_CLS, CLAIM_STATUS_LABEL, type ClaimStatus } from "@/lib/budget";
import { yen, fmtDate, fmtDateTime } from "@/lib/format";
import { approveClaim, markClaimReimbursed, rejectClaim, revertClaimApproval } from "../budget-actions";

export const dynamic = "force-dynamic";

const TABS: { key: ClaimStatus | "all"; label: string }[] = [
  { key: "pending", label: "承認待ち" },
  { key: "approved", label: "精算待ち" },
  { key: "reimbursed", label: "精算済み" },
  { key: "rejected", label: "却下" },
  { key: "all", label: "すべて" },
];

const inputCls = "rounded-md border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-sm";

// 経費精算の審査(主催)
export default async function AdminExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; event?: string }>;
}) {
  const user = await getAppUser();
  if (!user || user.role !== "admin") redirect("/login");
  const sp = await searchParams;
  const status = (TABS.some((t) => t.key === sp.status) ? sp.status : "pending") as ClaimStatus | "all";
  const eventFilter = sp.event ?? "";

  const admin = supabaseAdmin();
  let q = admin
    .from("tk_expense_claims")
    .select("*, tk_events(name)")
    .order("created_at", { ascending: status === "pending" })
    .limit(200);
  if (status !== "all") q = q.eq("status", status);
  if (eventFilter) q = q.eq("event_id", eventFilter);

  const [{ data: claims }, { data: events }, { data: openClaims }] = await Promise.all([
    q,
    admin.from("tk_events").select("id, name").order("created_at", { ascending: false }),
    admin.from("tk_expense_claims").select("status, amount, claimant_name, claimant_user_id").in("status", ["pending", "approved"]),
  ]);
  const list = claims ?? [];

  const eventIds = [...new Set(list.map((c) => c.event_id))];
  const { data: budgetItems } = eventIds.length
    ? await admin
        .from("tk_budget_items")
        .select("id, event_id, category, name")
        .in("event_id", eventIds)
        .eq("kind", "expense")
        .order("sort_order")
    : { data: [] };

  const pendingCount = (openClaims ?? []).filter((c) => c.status === "pending").length;
  const pendingSum = (openClaims ?? []).filter((c) => c.status === "pending").reduce((s, c) => s + c.amount, 0);
  // 精算待ち(承認済み・未払い)を人別に集計 → 支払い作業用
  const owed = new Map<string, { name: string; amount: number; count: number }>();
  for (const c of (openClaims ?? []).filter((c) => c.status === "approved")) {
    const o = owed.get(c.claimant_user_id) ?? { name: c.claimant_name, amount: 0, count: 0 };
    o.amount += c.amount;
    o.count += 1;
    owed.set(c.claimant_user_id, o);
  }

  const href = (s: string, e = eventFilter) => `/admin/expenses?status=${s}${e ? `&event=${e}` : ""}`;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-neutral-500">
          <Link href="/admin" className="hover:text-neutral-300">← 主催ダッシュボード</Link>
        </p>
        <h1 className="text-2xl font-bold">経費精算</h1>
        <p className="mt-1 text-sm text-neutral-400">
          キャスト・スタッフからの経費申請を承認/却下します。承認した経費は該当公演の収支(支出実績)に自動で計上されます。
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
          <p className="text-sm text-neutral-400">承認待ち</p>
          <p className="text-2xl font-bold">
            {pendingCount}件 <span className="text-base font-normal text-neutral-300">{yen(pendingSum)}</span>
          </p>
        </div>
        <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
          <p className="text-sm text-neutral-400">精算待ち(支払い予定)</p>
          {owed.size === 0 && <p className="text-sm text-neutral-500">なし</p>}
          {[...owed.entries()].map(([uid, o]) => (
            <p key={uid} className="text-sm">
              {o.name}: <span className="font-semibold">{yen(o.amount)}</span>
              <span className="text-neutral-500">({o.count}件)</span>
            </p>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key)}
            className={`rounded-full border px-3 py-1 text-sm ${status === t.key ? "border-amber-500 text-amber-400" : "border-neutral-700 text-neutral-300 hover:border-neutral-500"}`}
          >
            {t.label}
          </Link>
        ))}
        <form className="ml-auto flex items-center gap-2" action="/admin/expenses">
          <input type="hidden" name="status" value={status} />
          <select name="event" defaultValue={eventFilter} className={inputCls}>
            <option value="">全公演</option>
            {(events ?? []).map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <button className="rounded-md border border-neutral-700 px-3 py-1.5 text-sm hover:border-neutral-500">絞り込み</button>
        </form>
      </div>

      {list.length === 0 && <p className="text-sm text-neutral-500">該当する申請はありません。</p>}

      <div className="space-y-3">
        {list.map((c) => {
          const items = (budgetItems ?? []).filter((b) => b.event_id === c.event_id);
          const suggested = c.budget_item_id ?? items.find((b) => b.category === c.category)?.id ?? "";
          const st = c.status as ClaimStatus;
          return (
            <div key={c.id} className="rounded-lg border border-neutral-800 bg-neutral-900 p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-base font-medium">
                    {yen(c.amount)} <span className="text-neutral-300">{c.description}</span>
                  </p>
                  <p className="mt-0.5 text-neutral-400">
                    {c.claimant_name} ／ {c.category} ／ {fmtDate(c.spent_on)} 支払
                    {c.payee && ` ／ ${c.payee}`} ／ {(c.tk_events as { name: string } | null)?.name}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    申請 {fmtDateTime(c.created_at)}
                    {c.reviewed_at && ` ／ 審査 ${fmtDateTime(c.reviewed_at)}`}
                    {c.reimbursed_at && ` ／ 精算 ${fmtDateTime(c.reimbursed_at)}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {c.receipt_path ? (
                    <a href={`/expenses/receipt/${c.id}`} target="_blank" rel="noreferrer" className="text-amber-400 hover:underline">
                      領収書を表示
                    </a>
                  ) : (
                    <span className="text-xs text-neutral-500">領収書なし</span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${CLAIM_STATUS_CLS[st]}`}>{CLAIM_STATUS_LABEL[st]}</span>
                </div>
              </div>

              {c.review_comment && (
                <p className="mt-2 rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-300">コメント: {c.review_comment}</p>
              )}

              {st === "pending" && (
                <div className="mt-3 grid gap-3 border-t border-neutral-800 pt-3 lg:grid-cols-2">
                  <form action={approveClaim.bind(null, c.id)} className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <select name="budget_item_id" defaultValue={suggested} className={`${inputCls} min-w-0 flex-1`}>
                        <option value="">予算項目に紐づけない(予算外)</option>
                        {items.map((b) => (
                          <option key={b.id} value={b.id}>{b.category} / {b.name}</option>
                        ))}
                      </select>
                      <input name="comment" placeholder="コメント(任意)" className={`${inputCls} min-w-0 flex-1`} />
                    </div>
                    <button className="rounded-md bg-emerald-500 px-4 py-1.5 font-semibold text-black hover:bg-emerald-400">承認</button>
                  </form>
                  <form action={rejectClaim.bind(null, c.id)} className="space-y-2">
                    <input name="comment" required placeholder="却下理由(必須・申請者に表示されます)" className={`${inputCls} w-full`} />
                    <button className="rounded-md border border-red-700 px-4 py-1.5 font-semibold text-red-300 hover:bg-red-950">却下</button>
                  </form>
                </div>
              )}
              {st === "approved" && (
                <div className="mt-3 flex flex-wrap gap-3 border-t border-neutral-800 pt-3">
                  <form action={markClaimReimbursed.bind(null, c.id)}>
                    <button className="rounded-md bg-amber-500 px-4 py-1.5 font-semibold text-black hover:bg-amber-400">
                      精算済みにする(支払い完了)
                    </button>
                  </form>
                  <form action={revertClaimApproval.bind(null, c.id)}>
                    <button className="rounded-md border border-neutral-700 px-4 py-1.5 text-neutral-300 hover:border-neutral-500">
                      承認を取り消す
                    </button>
                  </form>
                </div>
              )}
              {st === "rejected" && (
                <div className="mt-3 border-t border-neutral-800 pt-3">
                  <form action={revertClaimApproval.bind(null, c.id)}>
                    <button className="text-xs text-neutral-400 hover:underline">承認待ちに戻す</button>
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
