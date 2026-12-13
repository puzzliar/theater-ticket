import Link from "next/link";
import { requirePayUser } from "@/lib/pay/access";
import { loadMySettlements } from "@/lib/pay/settlement-server";
import { netLabel, SETTLEMENT_STATUS_CLS, SETTLEMENT_STATUS_LABEL } from "@/lib/pay/settlement";
import { yen, fmtDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "あなたの精算書" };

// 本人の精算書一覧(出演者・スタッフ)。主催が確定したものだけを表示する
export default async function MySettlementsPage() {
  const user = await requirePayUser("/settlements");
  const list = await loadMySettlements(user.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">あなたの精算書</h1>
        <p className="mt-1 text-sm text-muted">
          公演ごとの精算(ギャラ・立替経費・代払いなどの差し引き)です。主催者が確定すると、ここに表示されます。
        </p>
      </div>

      {list.length === 0 && <p className="text-sm text-muted">確定済みの精算書はまだありません。</p>}

      <div className="space-y-3">
        {list.map((s) => (
          <Link
            key={s.id}
            href={`/settlements/${s.id}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-4 hover:border-line-strong"
          >
            <div>
              <p className="font-medium">{s.rh_productions?.name}</p>
              <p className="text-xs text-dim">
                {s.rh_productions?.core_organizations?.name}
                {` ／ 確定 ${fmtDateTime(s.confirmed_at)}`}
                {s.paid_at && ` ／ 精算完了 ${fmtDateTime(s.paid_at)}`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted">{netLabel(s.net_amount)}</span>
              <span className={`text-lg font-bold ${s.net_amount < 0 ? "text-red-700" : "text-accent-text"}`}>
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
