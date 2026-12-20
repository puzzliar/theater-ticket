// ZAGUMI精算: 予算・収支計算(純粋関数)。画面・CSVで同じ計算を使う。
//
// 用語:
// - 予算   : 予算項目に設定した計画額
// - 実績   : 入力された入出金(経費精算の承認分を含む)+ システム連動値(チケット売上・キャストギャラ・物販売上・物販バック)
// - 着地見込み(収支予測):
//     確定済み項目 → 実績
//     未確定項目   → max(予算, 実績)   (予算超過していれば実績を採用)
//     予算外の実績 → そのまま加算
//     承認待ちの経費申請 → 支出見込みに加算(保守的に見積もる)

export type BudgetKind = "income" | "expense";
export type AutoSource = "ticket_sales" | "cast_guarantee" | "merch_sales" | "merch_back";
export type ClaimStatus = "pending" | "approved" | "rejected" | "reimbursed";

export const INCOME_CATEGORIES = [
  "チケット収入",
  "物販収入",
  "助成金",
  "協賛・広告",
  "寄付・クラファン",
  "その他収入",
] as const;

export const EXPENSE_CATEGORIES = [
  "劇場費",
  "稽古場費",
  "出演料",
  "スタッフ費",
  "舞台美術",
  "照明",
  "音響",
  "衣装・メイク",
  "小道具",
  "宣伝・印刷",
  "制作費",
  "交通費",
  "運搬費",
  "飲食費",
  "雑費",
] as const;

export const KIND_LABEL: Record<BudgetKind, string> = { income: "収入", expense: "支出" };

export const AUTO_SOURCE_LABEL: Record<AutoSource, string> = {
  ticket_sales: "チケット売上と連動",
  cast_guarantee: "チケットバックと連動",
  merch_sales: "物販売上と連動",
  merch_back: "物販バックと連動",
};

export const AUTO_SOURCES = Object.keys(AUTO_SOURCE_LABEL) as AutoSource[];
export function isAutoSource(v: string | null | undefined): v is AutoSource {
  return !!v && (AUTO_SOURCES as string[]).includes(v);
}

export const CLAIM_STATUS_LABEL: Record<ClaimStatus, string> = {
  pending: "承認待ち",
  approved: "承認済み(未精算)",
  rejected: "却下",
  reimbursed: "精算済み",
};

export const CLAIM_STATUS_CLS: Record<ClaimStatus, string> = {
  pending: "border-amber-300 bg-amber-50 text-amber-800",
  approved: "border-sky-300 bg-sky-50 text-sky-800",
  rejected: "border-red-300 bg-red-50 text-red-700",
  reimbursed: "border-emerald-300 bg-emerald-50 text-emerald-800",
};

// 予算テンプレート(「テンプレートから作成」用)
export const BUDGET_TEMPLATE: {
  kind: BudgetKind;
  category: string;
  name: string;
  auto_source?: AutoSource;
}[] = [
  { kind: "income", category: "チケット収入", name: "チケット売上", auto_source: "ticket_sales" },
  { kind: "income", category: "物販収入", name: "物販売上", auto_source: "merch_sales" },
  { kind: "income", category: "助成金", name: "助成金・補助金" },
  { kind: "expense", category: "劇場費", name: "劇場使用料" },
  { kind: "expense", category: "稽古場費", name: "稽古場代" },
  { kind: "expense", category: "出演料", name: "チケットバック", auto_source: "cast_guarantee" },
  { kind: "expense", category: "出演料", name: "キャスト物販バック", auto_source: "merch_back" },
  { kind: "expense", category: "出演料", name: "出演料(固定)" },
  { kind: "expense", category: "スタッフ費", name: "スタッフ人件費" },
  { kind: "expense", category: "舞台美術", name: "美術製作費" },
  { kind: "expense", category: "照明", name: "照明費" },
  { kind: "expense", category: "音響", name: "音響費" },
  { kind: "expense", category: "衣装・メイク", name: "衣装・メイク費" },
  { kind: "expense", category: "小道具", name: "小道具費" },
  { kind: "expense", category: "宣伝・印刷", name: "チラシ・宣伝費" },
  { kind: "expense", category: "制作費", name: "制作経費" },
  { kind: "expense", category: "交通費", name: "交通費" },
  { kind: "expense", category: "雑費", name: "雑費" },
];

export interface BudgetItem {
  id: string;
  kind: BudgetKind;
  category: string;
  name: string;
  unit_price: number | null;
  quantity: number | null;
  amount: number;
  auto_source: AutoSource | null;
  is_closed: boolean;
  note: string;
  sort_order: number;
}

export interface ActualEntry {
  id: string;
  budget_item_id: string | null;
  kind: BudgetKind;
  category: string;
  amount: number;
}

export interface PendingClaim {
  amount: number;
  category: string;
}

export interface AutoActuals {
  ticket_sales: number;
  cast_guarantee: number;
  merch_sales: number; // ZAGUMIチケットの座組物販の確定売上
  merch_back: number; // 物販バック合計
}

export interface BudgetLine {
  key: string;
  itemId: string | null; // null = 予算外(カテゴリ単位で集約)
  kind: BudgetKind;
  category: string;
  name: string;
  budget: number;
  actual: number;
  autoActual: number; // actual のうちシステム連動分
  forecast: number;
  variance: number; // 収入: 実績-予算(+が良い) / 支出: 予算-実績(+が良い = 残予算)
  isClosed: boolean;
  autoSource: AutoSource | null;
}

export interface Totals {
  budget: number;
  actual: number;
  forecast: number;
}

export interface BudgetSummary {
  lines: BudgetLine[];
  income: Totals;
  expense: Totals;
  pendingClaims: number; // 承認待ち経費の合計(支出見込みに含む)
  balance: Totals; // 収入 - 支出
  breakEven: BreakEven | null;
}

export interface BreakEven {
  unitPrice: number; // 想定平均単価
  plannedQty: number | null; // 想定動員
  requiredQty: number; // 損益分岐の動員数(予算ベース)
}

export function itemPlannedAmount(unitPrice: number | null, quantity: number | null, amount: number): number {
  if (unitPrice != null && quantity != null) return Math.round(unitPrice * quantity);
  return amount;
}

export function summarizeBudget(
  items: BudgetItem[],
  entries: ActualEntry[],
  pending: PendingClaim[],
  auto: AutoActuals,
): BudgetSummary {
  const byItem = new Map<string, number>();
  const unassigned = new Map<string, { kind: BudgetKind; category: string; amount: number }>();
  const itemIds = new Set(items.map((i) => i.id));

  for (const e of entries) {
    if (e.budget_item_id && itemIds.has(e.budget_item_id)) {
      byItem.set(e.budget_item_id, (byItem.get(e.budget_item_id) ?? 0) + e.amount);
    } else {
      const key = `${e.kind}:${e.category}`;
      const u = unassigned.get(key) ?? { kind: e.kind, category: e.category, amount: 0 };
      u.amount += e.amount;
      unassigned.set(key, u);
    }
  }

  // 同じ連動元を複数項目に設定した場合の二重計上を防ぐため、最初の1項目にのみ連動値を載せる
  const usedAuto = new Set<AutoSource>();
  const lines: BudgetLine[] = [];
  const sorted = [...items].sort(
    (a, b) => (a.kind === b.kind ? a.sort_order - b.sort_order : a.kind === "income" ? -1 : 1),
  );
  for (const item of sorted) {
    let autoActual = 0;
    if (item.auto_source && !usedAuto.has(item.auto_source)) {
      autoActual = auto[item.auto_source];
      usedAuto.add(item.auto_source);
    }
    const actual = (byItem.get(item.id) ?? 0) + autoActual;
    const budget = item.amount;
    const forecast = item.is_closed ? actual : Math.max(budget, actual);
    lines.push({
      key: item.id,
      itemId: item.id,
      kind: item.kind,
      category: item.category,
      name: item.name,
      budget,
      actual,
      autoActual,
      forecast,
      variance: item.kind === "income" ? actual - budget : budget - actual,
      isClosed: item.is_closed,
      autoSource: item.auto_source,
    });
  }
  for (const [key, u] of unassigned) {
    lines.push({
      key: `unassigned:${key}`,
      itemId: null,
      kind: u.kind,
      category: u.category,
      name: "(予算外)",
      budget: 0,
      actual: u.amount,
      autoActual: 0,
      forecast: u.amount,
      variance: u.kind === "income" ? u.amount : -u.amount,
      isClosed: true,
      autoSource: null,
    });
  }

  const pendingClaims = pending.reduce((s, c) => s + c.amount, 0);
  const sum = (kind: BudgetKind): Totals => {
    const ls = lines.filter((l) => l.kind === kind);
    return {
      budget: ls.reduce((s, l) => s + l.budget, 0),
      actual: ls.reduce((s, l) => s + l.actual, 0),
      forecast: ls.reduce((s, l) => s + l.forecast, 0),
    };
  };
  const income = sum("income");
  const expense = sum("expense");
  expense.forecast += pendingClaims;

  // 損益分岐: チケット売上連動の予算項目(単価×想定動員)があれば算出
  let breakEven: BreakEven | null = null;
  const ticketItem = items.find((i) => i.auto_source === "ticket_sales" && i.unit_price && i.unit_price > 0);
  if (ticketItem && ticketItem.unit_price) {
    const otherIncome = income.budget - ticketItem.amount;
    const needed = Math.max(0, expense.budget - otherIncome);
    breakEven = {
      unitPrice: ticketItem.unit_price,
      plannedQty: ticketItem.quantity,
      requiredQty: Math.ceil(needed / ticketItem.unit_price),
    };
  }

  return {
    lines,
    income,
    expense,
    pendingClaims,
    balance: {
      budget: income.budget - expense.budget,
      actual: income.actual - expense.actual,
      forecast: income.forecast - expense.forecast,
    },
    breakEven,
  };
}

// 領収書として受け付けるファイル
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
export const RECEIPT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
];
