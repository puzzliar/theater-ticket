import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/auth";
import { loadZagumi } from "@/lib/zagumi-server";
import { LINE_KIND_LABEL, SETTLEMENT_STATUS_LABEL, totalsFromRow } from "@/lib/zagumi";

// 座組精算CSV(一覧 + 明細)。Excelで開けるようBOM付きUTF-8。確定済みは確定値、未確定は現在の計算値
export async function GET(_req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const user = await getAppUser();
  if (!user || user.role !== "admin") return new NextResponse("forbidden", { status: 403 });
  const { eventId } = await ctx.params;
  const data = await loadZagumi(eventId);
  if (!data) return new NextResponse("not found", { status: 404 });

  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const row = (cols: unknown[]) => cols.map(esc).join(",");

  const out: string[] = [];
  out.push(row([`【座組精算】${data.event.name}`]));
  out.push(row(["名前", "役割", "区分", "状態", "報酬合計", "源泉徴収税額", "立替・実費", "控除", "差引(+支払/−徴収)", "確定日時", "精算完了日時", "メモ"]));
  for (const v of data.members) {
    const t = v.settlement ? totalsFromRow(v.settlement) : v.draft.totals;
    out.push(row([
      v.member.name,
      v.member.role_label,
      v.isCast ? "キャスト" : "スタッフ",
      SETTLEMENT_STATUS_LABEL[v.status] + (v.outdated ? "(要再確定)" : ""),
      t.grossFee,
      t.withholdingTax,
      t.reimbursement,
      t.deduction,
      t.net,
      v.settlement?.confirmed_at ?? "",
      v.settlement?.paid_at ?? "",
      v.settlement?.payment_note || v.member.note,
    ]));
  }
  out.push(row(["支払総額", "", "", "", "", "", "", "", data.totals.payout]));
  out.push(row(["徴収総額", "", "", "", "", "", "", "", data.totals.collect]));
  out.push(row(["源泉徴収税額合計", "", "", "", "", data.totals.withholdingTax]));
  out.push("");
  out.push(row(["【明細】"]));
  out.push(row(["名前", "区分", "項目", "金額", "補足"]));
  for (const v of data.members) {
    const lines = v.settlement ? v.settlement.lines : v.draft.lines;
    for (const l of lines) {
      out.push(row([v.member.name, LINE_KIND_LABEL[l.kind], l.label, l.kind === "deduction" ? -l.amount : l.amount, l.detail ?? ""]));
    }
  }

  return new NextResponse("﻿" + out.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="zagumi-${eventId}.csv"`,
    },
  });
}
