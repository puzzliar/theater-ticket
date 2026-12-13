import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requirePayUser, listClaimableProductions } from "@/lib/pay/access";
import { CLAIM_STATUS_CLS, CLAIM_STATUS_LABEL, type ClaimStatus } from "@/lib/pay/budget";
import { yen, fmtDate, fmtDateTime, todayJst } from "@/lib/format";
import ExpenseClaimForm from "./ExpenseClaimForm";
import { withdrawExpenseClaim } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "経費申請" };

// 立替経費の申請(座組のメンバー・主催)。自分の申請だけを表示する
export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ production?: string }> }) {
  const user = await requirePayUser("/expenses");
  const sp = await searchParams;

  const [productions, { data: claims }] = await Promise.all([
    listClaimableProductions(user.id),
    supabaseAdmin()
      .from("py_expense_claims")
      .select("*, rh_productions(name)")
      .eq("claimant_profile_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  const open = productions.filter((p) => p.status !== "closed");
  const list = claims ?? [];
  const sumBy = (s: ClaimStatus) => list.filter((c) => c.status === s).reduce((t, c) => t + c.amount, 0);
  const defaultId = productions.some((p) => p.id === sp.production) ? sp.production! : (open[0]?.id ?? null);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">経費申請</h1>
        <p className="mt-1 text-sm text-muted">
          公演のために立て替えた経費を申請します。主催者が承認すると、精算書に載るか、個別に支払われます。領収書の添付は任意です。
        </p>
      </div>

      <ExpenseClaimForm
        productions={(open.length ? open : productions).map((p) => ({ id: p.id, name: p.name, orgName: p.org.kind === "personal" ? "セルフ公演" : p.org.name }))}
        defaultProductionId={defaultId}
        today={todayJst()}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">あなたの申請</h2>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="text-muted">承認待ち</p>
            <p className="text-lg font-semibold">{yen(sumBy("pending"))}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="text-muted">承認済み・支払い待ち</p>
            <p className="text-lg font-semibold">{yen(sumBy("approved"))}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="text-muted">精算済み</p>
            <p className="text-lg font-semibold">{yen(sumBy("reimbursed"))}</p>
          </div>
        </div>

        {list.length === 0 && <p className="text-sm text-muted">まだ申請はありません。</p>}
        <div className="space-y-2">
          {list.map((c) => (
            <div key={c.id} className="rounded-xl border border-line bg-surface p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {c.description} <span className="text-muted">／ {c.category}</span>
                </p>
                <span className={`rounded-full border px-2 py-0.5 text-xs ${CLAIM_STATUS_CLS[c.status as ClaimStatus]}`}>
                  {CLAIM_STATUS_LABEL[c.status as ClaimStatus]}
                </span>
              </div>
              <p className="mt-1 text-fg-2">
                {yen(c.amount)} ／ {fmtDate(c.spent_on)} 支払
                {c.payee && ` ／ ${c.payee}`} ／ {(c.rh_productions as { name: string } | null)?.name}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                <span>申請 {fmtDateTime(c.created_at)}</span>
                {c.receipt_path ? (
                  <a href={`/expenses/receipt/${c.id}`} target="_blank" rel="noreferrer" className="text-accent-text hover:underline">
                    領収書を表示
                  </a>
                ) : (
                  <span>領収書なし</span>
                )}
                {c.status === "pending" && (
                  <form action={withdrawExpenseClaim.bind(null, c.id)}>
                    <button className="text-red-700 hover:underline">取り下げ</button>
                  </form>
                )}
              </div>
              {c.review_comment && (
                <p className={`mt-2 rounded-lg bg-surface-2 px-2 py-1 text-xs ${c.status === "rejected" ? "text-red-700" : "text-fg-2"}`}>
                  主催者のコメント: {c.review_comment}
                </p>
              )}
            </div>
          ))}
        </div>
        <p className="text-xs text-dim">
          承認された経費の支払い明細は <Link href="/settlements" className="underline">精算書</Link> で確認できます(主催者が精算書を確定したあと)。
        </p>
      </section>
    </div>
  );
}
