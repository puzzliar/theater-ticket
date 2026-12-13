import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { loadMySettlements } from "@/lib/zagumi-server";
import { netLabel, SETTLEMENT_STATUS_CLS, SETTLEMENT_STATUS_LABEL } from "@/lib/zagumi";
import { yen, fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

// 本人の座組精算書一覧(キャスト・スタッフ)。主催が確定したものだけを表示する
export default async function MySettlementsPage() {
  const user = await getAppUser();
  if (!user) redirect("/login");
  const list = await loadMySettlements(user.userId);
  const back = user.role === "admin" ? "/admin" : user.role === "cast" ? "/cast" : "/reception";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-neutral-500">
          <Link href={back} className="hover:text-neutral-300">← ダッシュボード</Link>
        </p>
        <h1 className="text-2xl font-bold">あなたの精算書</h1>
        <p className="mt-1 text-sm text-neutral-400">
          公演ごとの座組精算(ギャラ・立替経費・代払い等の差し引き)です。主催が確定すると表示されます。
        </p>
      </div>

      {list.length === 0 && <p className="text-sm text-neutral-500">確定済みの精算書はまだありません。</p>}

      <div className="space-y-3">
        {list.map((s) => (
          <Link
            key={s.id}
            href={`/settlements/${s.id}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-900 p-4 hover:border-neutral-600"
          >
            <div>
              <p className="font-medium">{s.tk_events?.name}</p>
              <p className="text-xs text-neutral-500">
                確定 {fmtDateTime(s.confirmed_at)}
                {s.paid_at && ` ／ 精算完了 ${fmtDateTime(s.paid_at)}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-neutral-400">{netLabel(s.net_amount)}</span>
              <span className={`text-lg font-bold ${s.net_amount < 0 ? "text-red-400" : "text-amber-400"}`}>
                {yen(Math.abs(s.net_amount))}
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-xs ${SETTLEMENT_STATUS_CLS[s.status]}`}>
                {SETTLEMENT_STATUS_LABEL[s.status]}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
