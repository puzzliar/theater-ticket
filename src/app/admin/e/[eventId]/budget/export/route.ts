import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/auth";
import { loadEventBudget } from "@/lib/budget-server";
import { KIND_LABEL } from "@/lib/budget";

// 予算・収支CSV(予実表 + 実績明細)。Excelで開けるようBOM付きUTF-8
export async function GET(_req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const user = await getAppUser();
  if (!user || user.role !== "admin") return new NextResponse("forbidden", { status: 403 });
  const { eventId } = await ctx.params;
  const { items, entries, summary } = await loadEventBudget(eventId);
  const itemName = new Map(items.map((i) => [i.id, i.name]));

  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const row = (cols: unknown[]) => cols.map(esc).join(",");

  const out: string[] = [];
  out.push(row(["【予実表】"]));
  out.push(row(["区分", "費目", "項目", "予算", "実績", "うち自動連動", "差異", "着地見込み", "確定"]));
  for (const l of summary.lines) {
    out.push(row([KIND_LABEL[l.kind], l.category, l.name, l.budget, l.actual, l.autoActual, l.variance, l.forecast, l.isClosed ? "確定" : ""]));
  }
  out.push(row(["収入合計", "", "", summary.income.budget, summary.income.actual, "", "", summary.income.forecast]));
  out.push(row(["支出合計", "", "", summary.expense.budget, summary.expense.actual, "", "", summary.expense.forecast]));
  out.push(row(["(うち承認待ち経費)", "", "", "", "", "", "", summary.pendingClaims]));
  out.push(row(["収支", "", "", summary.balance.budget, summary.balance.actual, "", "", summary.balance.forecast]));
  out.push("");
  out.push(row(["【実績明細】"]));
  out.push(row(["日付", "区分", "費目", "予算項目", "内容", "取引先", "金額", "経費精算"]));
  for (const e of entries) {
    out.push(row([
      e.occurred_on,
      KIND_LABEL[e.kind],
      e.category,
      e.budget_item_id ? itemName.get(e.budget_item_id) ?? "" : "予算外",
      e.description,
      e.counterparty,
      e.amount,
      e.expense_claim_id ? "○" : "",
    ]));
  }

  return new NextResponse("﻿" + out.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="budget-${eventId}.csv"`,
    },
  });
}
