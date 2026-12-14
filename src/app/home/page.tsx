import Link from "next/link";
import { requirePayUser, listAdminProductions, listMemberProductions } from "@/lib/pay/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { yen } from "@/lib/format";
import { PRODUCTION_STATUS_LABEL } from "@/components/ProductionHeader";
import { signOut } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "ホーム" };

// ZAGUMI精算のホーム。主催する公演(予算・経費・精算の管理)と、自分の経費申請・精算書への入口
export default async function PayHomePage() {
  const user = await requirePayUser("/home");
  const [adminProductions, memberProductions] = await Promise.all([listAdminProductions(user.id), listMemberProductions(user.id)]);
  const admin = supabaseAdmin();

  const adminIds = adminProductions.map((p) => p.id);
  const [{ data: pending }, { data: myClaims }] = await Promise.all([
    adminIds.length
      ? admin.from("py_expense_claims").select("production_id, amount").in("production_id", adminIds).eq("status", "pending")
      : Promise.resolve({ data: [] as { production_id: string; amount: number }[] }),
    admin.from("py_expense_claims").select("status, amount").eq("claimant_profile_id", user.id).in("status", ["pending", "approved"]),
  ]);
  const pendingByProduction = new Map<string, { count: number; amount: number }>();
  for (const c of pending ?? []) {
    const v = pendingByProduction.get(c.production_id) ?? { count: 0, amount: 0 };
    v.count += 1;
    v.amount += c.amount;
    pendingByProduction.set(c.production_id, v);
  }
  const myPending = (myClaims ?? []).filter((c) => c.status === "pending");
  const myApproved = (myClaims ?? []).filter((c) => c.status === "approved");
  const memberOnly = memberProductions.filter((p) => !adminIds.includes(p.id));

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">ホーム</h1>
          <p className="mt-1 text-sm text-muted">{user.profile.display_name || user.email} さん</p>
        </div>
        <form action={signOut}>
          <button className="text-sm text-muted hover:underline">ログアウト</button>
        </form>
      </div>

      <section className="grid gap-3 sm:grid-cols-2">
        <Link href="/expenses" className="rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] hover:border-accent/50">
          <p className="text-sm text-muted">あなたの経費申請</p>
          <p className="mt-1 text-lg font-semibold">
            承認待ち {myPending.length}件
            <span className="ml-3 text-base font-normal text-fg-2">支払い待ち {yen(myApproved.reduce((s, c) => s + c.amount, 0))}</span>
          </p>
          <p className="mt-2 text-sm font-semibold text-accent-text">立て替えた経費を申請する →</p>
        </Link>
        <Link href="/settlements" className="rounded-xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] hover:border-accent/50">
          <p className="text-sm text-muted">あなたの精算書</p>
          <p className="mt-1 text-lg font-semibold">ギャラ・立替・控除の明細</p>
          <p className="mt-2 text-sm font-semibold text-accent-text">精算書を見る →</p>
        </Link>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">主催している公演</h2>
        {adminProductions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong p-5 text-sm text-muted">
            主催している公演はありません。ZAGUMI精算は、ZAGUMIスケジュールまたは ZAGUMIシフトで作った座組(団体)と公演をそのまま使います。座組の管理者になると、ここに公演が並び、予算・経費・座組精算を管理できます。
          </p>
        ) : (
          <div className="grid gap-3">
            {adminProductions.map((p) => {
              const pc = pendingByProduction.get(p.id);
              return (
                <Link key={p.id} href={`/p/${p.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 hover:border-accent/50">
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-xs text-muted">
                      {p.org.kind === "personal" ? "セルフ公演" : p.org.name} ／ {PRODUCTION_STATUS_LABEL[p.status]}
                      {p.opens_on && ` ／ 初日 ${p.opens_on}`}
                      {p.tk_event_id && " ／ チケット連動"}
                    </p>
                  </div>
                  {pc ? (
                    <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs text-amber-800">
                      経費の承認待ち {pc.count}件 {yen(pc.amount)}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {memberOnly.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">参加している公演</h2>
          <ul className="grid gap-2 text-sm">
            {memberOnly.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3">
                <span>
                  <span className="font-medium">{p.name}</span>
                  <span className="ml-2 text-xs text-muted">{p.org.name} ／ {PRODUCTION_STATUS_LABEL[p.status]}</span>
                </span>
                <Link href={`/expenses?production=${p.id}`} className="text-sm text-accent-text hover:underline">経費を申請</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
