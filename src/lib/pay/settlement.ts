// ZAGUMI精算: 座組精算の計算(純粋関数)。画面・CSV・精算書で同じ計算を使う。
//
//   差引支払額 = 報酬合計 − 源泉徴収税額 + 立替・実費 − 控除
//
// 報酬   : 固定ギャラ + チケットバック(ZAGUMIチケットの扱い売上からギャラルールで算出)
//          + 物販バック(ZAGUMIチケットの座組物販。販売時のバックルールで算出) + 報酬調整(手当等)
// 立替   : 承認済み・未精算の経費申請 + 実費調整(源泉対象外)
// 控除   : キャスト代払い(主催と現金精算)の注文代金 + 控除調整(前払い・ノルマ不足分など)

// v2: 物販バック(merch_back)の明細を追加
export const SETTLEMENT_CALC_VERSION = 2;

export type LineKind = "fee" | "reimbursement" | "deduction";
export type LineSource = "base_fee" | "ticket_back" | "merch_back" | "expense_claim" | "cast_paid_order" | "adjustment";

export interface SettlementLine {
  kind: LineKind;
  source: LineSource;
  label: string;
  amount: number;
  refId?: string; // 経費申請ID / 注文ID / 調整ID
  detail?: string;
}

export interface SettlementTotals {
  grossFee: number;
  withholdingTax: number;
  reimbursement: number;
  deduction: number;
  net: number;
}

export interface SettlementInput {
  baseFee: number;
  withholding: boolean;
  ticketBack: { amount: number; count: number; sales: number } | null; // キャストのみ
  merchBack: { amount: number; qty: number; sales: number } | null; // キャストのみ(扱い・個別グッズの物販)
  claims: { id: string; description: string; category: string; amount: number; spent_on: string }[];
  castPaidOrders: { id: string; buyer_name: string; stageName: string; total: number; qty: number }[];
  adjustments: { id: string; kind: LineKind; label: string; amount: number; note: string }[];
}

export const LINE_KIND_LABEL: Record<LineKind, string> = {
  fee: "報酬",
  reimbursement: "立替・実費",
  deduction: "控除",
};

export const ADJUSTMENT_KIND_HINT: Record<LineKind, string> = {
  fee: "報酬(源泉対象): 手当など",
  reimbursement: "実費(源泉対象外): 交通費の実費など",
  deduction: "控除・請求: 前払い済み・ノルマ不足分など",
};

export const SETTLEMENT_STATUS_LABEL = {
  draft: "未確定",
  confirmed: "確定(未精算)",
  paid: "精算完了",
} as const;
export type SettlementStatus = keyof typeof SETTLEMENT_STATUS_LABEL;

export const SETTLEMENT_STATUS_CLS: Record<SettlementStatus, string> = {
  draft: "border-line-strong bg-surface-2 text-muted",
  confirmed: "border-sky-300 bg-sky-50 text-sky-800",
  paid: "border-emerald-300 bg-emerald-50 text-emerald-800",
};

// 報酬・料金の源泉徴収税額(所得税法204条1項1号/2号、復興特別所得税込み)
//   100万円以下: 10.21% / 100万円超の部分: 20.42%。1円未満切り捨て
export function withholdingTax(fee: number): number {
  if (fee <= 0) return 0;
  if (fee <= 1_000_000) return Math.floor((fee * 1021) / 10000);
  return Math.floor(((fee - 1_000_000) * 2042) / 10000) + 102_100;
}

export function buildSettlementLines(input: SettlementInput): SettlementLine[] {
  const lines: SettlementLine[] = [];
  if (input.baseFee > 0) {
    lines.push({ kind: "fee", source: "base_fee", label: "固定ギャラ", amount: input.baseFee });
  }
  if (input.ticketBack && input.ticketBack.amount > 0) {
    lines.push({
      kind: "fee",
      source: "ticket_back",
      label: "チケットバック",
      amount: input.ticketBack.amount,
      detail: `扱い ${input.ticketBack.count}枚 / 売上 ¥${input.ticketBack.sales.toLocaleString("ja-JP")}`,
    });
  }
  if (input.merchBack && input.merchBack.amount > 0) {
    lines.push({
      kind: "fee",
      source: "merch_back",
      label: "物販バック",
      amount: input.merchBack.amount,
      detail: `扱い ${input.merchBack.qty}点 / 売上 ¥${input.merchBack.sales.toLocaleString("ja-JP")}`,
    });
  }
  for (const a of input.adjustments.filter((a) => a.kind === "fee")) {
    lines.push({ kind: "fee", source: "adjustment", label: a.label, amount: a.amount, refId: a.id, detail: a.note || undefined });
  }
  for (const c of input.claims) {
    lines.push({
      kind: "reimbursement",
      source: "expense_claim",
      label: `立替経費: ${c.description}`,
      amount: c.amount,
      refId: c.id,
      detail: `${c.category} / ${c.spent_on}`,
    });
  }
  for (const a of input.adjustments.filter((a) => a.kind === "reimbursement")) {
    lines.push({ kind: "reimbursement", source: "adjustment", label: a.label, amount: a.amount, refId: a.id, detail: a.note || undefined });
  }
  for (const o of input.castPaidOrders) {
    lines.push({
      kind: "deduction",
      source: "cast_paid_order",
      label: `キャスト代払い: ${o.buyer_name} 様`,
      amount: o.total,
      refId: o.id,
      detail: `${o.stageName} / ${o.qty}枚`,
    });
  }
  for (const a of input.adjustments.filter((a) => a.kind === "deduction")) {
    lines.push({ kind: "deduction", source: "adjustment", label: a.label, amount: a.amount, refId: a.id, detail: a.note || undefined });
  }
  return lines;
}

export function totalsOf(lines: SettlementLine[], withholding: boolean): SettlementTotals {
  const sum = (k: LineKind) => lines.filter((l) => l.kind === k).reduce((s, l) => s + l.amount, 0);
  const grossFee = sum("fee");
  const tax = withholding ? withholdingTax(grossFee) : 0;
  const reimbursement = sum("reimbursement");
  const deduction = sum("deduction");
  return {
    grossFee,
    withholdingTax: tax,
    reimbursement,
    deduction,
    net: grossFee - tax + reimbursement - deduction,
  };
}

export function computeSettlement(input: SettlementInput): { lines: SettlementLine[]; totals: SettlementTotals } {
  const lines = buildSettlementLines(input);
  return { lines, totals: totalsOf(lines, input.withholding) };
}

// 差引額の表示: + は主催からの支払、− はメンバーからの徴収
export function netLabel(net: number): string {
  if (net > 0) return "お支払い額";
  if (net < 0) return "ご請求額(主催へお支払いください)";
  return "差引額";
}

// 確定済み精算書(DB行)の合計値
export function totalsFromRow(s: {
  gross_fee: number;
  withholding_tax: number;
  reimbursement: number;
  deduction: number;
  net_amount: number;
}): SettlementTotals {
  return {
    grossFee: s.gross_fee,
    withholdingTax: s.withholding_tax,
    reimbursement: s.reimbursement,
    deduction: s.deduction,
    net: s.net_amount,
  };
}
