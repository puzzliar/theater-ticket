import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/core/session";
import { isOrgAdmin, loadProduction } from "@/lib/pay/access";
import { loadSettlementBoard } from "@/lib/pay/settlement-server";
import { LINE_KIND_LABEL, SETTLEMENT_STATUS_LABEL, totalsFromRow } from "@/lib/pay/settlement";
import { csvResponse, csvRow as row } from "@/lib/pay/csv";

export const dynamic = "force-dynamic";

// 座組精算 CSV(一覧 + 明細)。確定済みは確定値、未確定は現在の計算値
export async function GET(_req: Request, ctx: { params: Promise<{ productionId: string }> }) {
  const { productionId } = await ctx.params;
  const user = await getSessionUser();
  const production = user ? await loadProduction(productionId) : null;
  if (!user || !production || !(await isOrgAdmin(user.id, production.org_id))) return new NextResponse("forbidden", { status: 403 });

  const board = await loadSettlementBoard(production);
  const out: string[] = [];
  out.push(row([`【座組精算】${production.name}`]));
  out.push(row(["名前", "役割", "区分", "状態", "報酬合計", "源泉徴収税額", "立替・実費", "控除", "差引(+支払/−徴収)", "確定日時", "精算完了日時", "メモ"]));
  for (const v of board.members) {
    const t = v.settlement ? totalsFromRow(v.settlement) : v.draft.totals;
    out.push(
      row([
        v.member.name,
        v.member.role_label,
        v.isParticipant ? "参加者" : "参加者以外",
        SETTLEMENT_STATUS_LABEL[v.status] + (v.outdated ? "(要再確定)" : ""),
        t.grossFee,
        t.withholdingTax,
        t.reimbursement,
        t.deduction,
        t.net,
        v.settlement?.confirmed_at ?? "",
        v.settlement?.paid_at ?? "",
        v.settlement?.payment_note || v.member.note,
      ]),
    );
  }
  out.push(row(["支払総額", "", "", "", "", "", "", "", board.totals.payout]));
  out.push(row(["徴収総額", "", "", "", "", "", "", "", board.totals.collect]));
  out.push(row(["源泉徴収税額合計", "", "", "", "", board.totals.withholdingTax]));
  out.push("");
  out.push(row(["【明細】"]));
  out.push(row(["名前", "区分", "項目", "金額", "補足"]));
  for (const v of board.members) {
    const lines = v.settlement ? v.settlement.lines : v.draft.lines;
    for (const l of lines) {
      out.push(row([v.member.name, LINE_KIND_LABEL[l.kind], l.label, l.kind === "deduction" ? -l.amount : l.amount, l.detail ?? ""]));
    }
  }
  return csvResponse(out, `settlement-${productionId}.csv`);
}
