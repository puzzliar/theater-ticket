import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { claimableEvents } from "@/lib/expenses";
import { CLAIM_STATUS_LABEL, CLAIM_STATUS_CLS as STATUS_CLS, type ClaimStatus } from "@/lib/budget";
import { yen, fmtDate, fmtDateTime, todayJst } from "@/lib/format";
import ExpenseClaimForm from "./ExpenseClaimForm";
import { withdrawExpenseClaim } from "./actions";

export const dynamic = "force-dynamic";


// 経費申請(キャスト・スタッフ・主催)。自分の申請のみ表示する
export default async function ExpensesPage() {
  const user = await getAppUser();
  if (!user) redirect("/login");

  const admin = supabaseAdmin();
  const [events, { data: claims }] = await Promise.all([
    claimableEvents(user),
    admin
      .from("tk_expense_claims")
      .select("*, tk_events(name)")
      .eq("claimant_user_id", user.userId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const list = claims ?? [];
  const sumBy = (s: ClaimStatus) => list.filter((c) => c.status === s).reduce((t, c) => t + c.amount, 0);
  const back = user.role === "admin" ? "/admin" : user.role === "cast" ? "/cast" : "/reception";

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-neutral-500">
          <Link href={back} className="hover:text-neutral-300">← ダッシュボード</Link>
          <span className="mx-2">·</span>
          <Link href="/settlements" className="hover:text-neutral-300">あなたの精算書</Link>
        </p>
        <h1 className="text-2xl font-bold">経費精算の申請</h1>
        <p className="mt-1 text-sm text-neutral-400">
          立て替えた経費を申請してください。主催が承認すると精算(お支払い)されます。領収書の添付は任意です。
        </p>
      </div>

      <ExpenseClaimForm events={events} today={todayJst()} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">あなたの申請</h2>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-3">
            <p className="text-neutral-400">承認待ち</p>
            <p className="text-lg font-semibold">{yen(sumBy("pending"))}</p>
          </div>
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-3">
            <p className="text-neutral-400">承認済み・精算待ち</p>
            <p className="text-lg font-semibold">{yen(sumBy("approved"))}</p>
          </div>
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-3">
            <p className="text-neutral-400">精算済み</p>
            <p className="text-lg font-semibold">{yen(sumBy("reimbursed"))}</p>
          </div>
        </div>

        {list.length === 0 && <p className="text-sm text-neutral-500">まだ申請はありません。</p>}
        <div className="space-y-2">
          {list.map((c) => (
            <div key={c.id} className="rounded-lg border border-neutral-800 bg-neutral-900 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {c.description} <span className="text-neutral-400">／ {c.category}</span>
                </p>
                <span className={`rounded-full border px-2 py-0.5 text-xs ${STATUS_CLS[c.status as ClaimStatus]}`}>
                  {CLAIM_STATUS_LABEL[c.status as ClaimStatus]}
                </span>
              </div>
              <p className="mt-1 text-neutral-300">
                {yen(c.amount)} ／ {fmtDate(c.spent_on)} 支払
                {c.payee && ` ／ ${c.payee}`} ／ {(c.tk_events as { name: string } | null)?.name}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                <span>申請 {fmtDateTime(c.created_at)}</span>
                {c.receipt_path ? (
                  <a href={`/expenses/receipt/${c.id}`} target="_blank" rel="noreferrer" className="text-amber-400 hover:underline">
                    領収書を表示
                  </a>
                ) : (
                  <span>領収書なし</span>
                )}
                {c.status === "pending" && (
                  <form action={withdrawExpenseClaim.bind(null, c.id)}>
                    <button className="text-red-400 hover:underline">取り下げ</button>
                  </form>
                )}
              </div>
              {c.review_comment && (
                <p className={`mt-2 rounded bg-neutral-800 px-2 py-1 text-xs ${c.status === "rejected" ? "text-red-300" : "text-neutral-300"}`}>
                  主催コメント: {c.review_comment}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
