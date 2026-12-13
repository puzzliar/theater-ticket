import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAppUser } from "@/lib/auth";
import { loadSettlementFor } from "@/lib/zagumi-server";
import { SETTLEMENT_STATUS_LABEL, totalsFromRow } from "@/lib/zagumi";
import { fmtDateTime } from "@/lib/format";
import SettlementStatement from "@/components/SettlementStatement";
import PrintButton from "./PrintButton";

export const dynamic = "force-dynamic";

// 精算書(確定スナップショット)。主催または本人のみ閲覧可。印刷して手渡し・PDF保存できる
export default async function SettlementPage({ params }: { params: Promise<{ settlementId: string }> }) {
  const user = await getAppUser();
  if (!user) redirect("/login");
  const { settlementId } = await params;
  const s = await loadSettlementFor(settlementId, user);
  if (!s) notFound();

  const back = user.role === "admin" ? `/admin/e/${s.event_id}/zagumi#m-${s.member_id}` : "/settlements";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link href={back} className="text-sm text-neutral-500 hover:text-neutral-300">← 戻る</Link>
        <PrintButton />
      </div>

      <article className="mx-auto max-w-2xl rounded-xl border border-neutral-800 bg-neutral-900 p-6 print:max-w-none print:border-0 print:bg-white print:p-0 print:text-black">
        <header className="mb-4 border-b border-neutral-700 pb-3 print:border-neutral-500">
          <p className="text-xs text-neutral-500 print:text-neutral-600">座組精算書</p>
          <h1 className="text-xl font-bold">{s.tk_events?.name}</h1>
          <p className="mt-2 text-lg">
            {s.member_name} 様
            {s.role_label && <span className="ml-2 text-sm text-neutral-400 print:text-neutral-600">({s.role_label})</span>}
          </p>
          <p className="mt-1 text-xs text-neutral-500 print:text-neutral-600">
            {SETTLEMENT_STATUS_LABEL[s.status]} ／ 確定 {fmtDateTime(s.confirmed_at)}
            {s.paid_at && ` ／ 精算完了 ${fmtDateTime(s.paid_at)}`}
            {s.payment_note && ` ／ ${s.payment_note}`}
          </p>
        </header>

        <SettlementStatement lines={s.lines} totals={totalsFromRow(s)} withholding={s.withholding_tax > 0} />

        <footer className="mt-6 space-y-1 text-xs text-neutral-500 print:text-neutral-600">
          <p>チケットバックは確定時点の扱い売上(支払済み+本精算で相殺するキャスト代払い)と販売時のギャラルールで計算しています。</p>
          <p>内容に相違がある場合は主催までご連絡ください。</p>
        </footer>
      </article>
    </div>
  );
}
