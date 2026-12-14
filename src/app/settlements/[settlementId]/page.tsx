import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePayUser } from "@/lib/pay/access";
import { loadSettlementFor } from "@/lib/pay/settlement-server";
import { SETTLEMENT_STATUS_LABEL, totalsFromRow } from "@/lib/pay/settlement";
import { fmtDateTime } from "@/lib/format";
import SettlementStatement from "@/components/SettlementStatement";
import PrintButton from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "精算書" };

// 精算書(確定スナップショット)。主催または本人だけが見られる。印刷して手渡し・PDF保存できる
export default async function SettlementPage({ params }: { params: Promise<{ settlementId: string }> }) {
  const { settlementId } = await params;
  const user = await requirePayUser(`/settlements/${settlementId}`);
  const found = await loadSettlementFor(settlementId, user.id);
  if (!found) notFound();
  const { settlement: s, isAdmin } = found;
  const back = isAdmin ? `/p/${s.production_id}/settlement#m-${s.member_id}` : "/settlements";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link href={back} className="text-sm text-muted hover:text-fg">← 戻る</Link>
        <PrintButton />
      </div>

      <article className="mx-auto max-w-2xl rounded-xl border border-line bg-surface p-6 print:max-w-none print:border-0 print:p-0 print:text-black">
        <header className="mb-4 border-b border-line pb-3 print:border-neutral-500">
          <p className="text-xs text-muted print:text-neutral-600">精算書 ／ {s.rh_productions?.core_organizations?.name}</p>
          <h1 className="text-xl font-bold">{s.rh_productions?.name}</h1>
          <p className="mt-2 text-lg">
            {s.member_name} 様
            {s.role_label && <span className="ml-2 text-sm text-muted print:text-neutral-600">({s.role_label})</span>}
          </p>
          <p className="mt-1 text-xs text-dim print:text-neutral-600">
            {SETTLEMENT_STATUS_LABEL[s.status]} ／ 確定 {fmtDateTime(s.confirmed_at)}
            {s.paid_at && ` ／ 精算完了 ${fmtDateTime(s.paid_at)}`}
            {s.payment_note && ` ／ ${s.payment_note}`}
          </p>
        </header>

        <SettlementStatement lines={s.lines} totals={totalsFromRow(s)} withholding={s.withholding_tax > 0} />

        <footer className="mt-6 space-y-1 text-xs text-dim print:text-neutral-600">
          <p>チケットバックは、確定した時点の扱い売上(支払済み+この精算で相殺するキャスト代払い)と販売時のチケットバックの設定で計算しています。</p>
          <p>内容に違いがある場合は主催者までご連絡ください。</p>
        </footer>
      </article>
    </div>
  );
}
