// 座組物販の計算(純粋関数)。主催画面・キャスト画面・座組精算・予算・CSVで同じ計算を使う。
//
// 物販バックの帰属:
//   キャスト個別商品(ブロマイド等)   → 商品のキャスト
//   それ以外(パンフ・Tシャツ等)       → 注文の扱いキャスト(「一般」ならバックなし)
// バックのルール(なし / 売上×率 / 1点あたり定額)は販売時に明細へスナップショット保存し、
// 後から商品設定を変えても過去の計算が再現できるようにする。

export type MerchBackType = "none" | "rate" | "fixed";
export type MerchChannel = "online" | "door";

export interface MerchBackRule {
  back_type: MerchBackType;
  back_rate: number | null;
  back_amount: number | null;
}

export interface MerchProduct extends MerchBackRule {
  id: string;
  event_id: string;
  name: string;
  description: string;
  price: number;
  stock: number | null;
  cast_id: string | null;
  channels: MerchChannel[];
  max_per_order: number;
  is_active: boolean;
  sort_order: number;
}

export interface MerchOrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  qty: number;
  unit_price: number;
  back_cast_id: string | null;
  back_snapshot: MerchBackRule | null;
}

export interface MerchOrder {
  id: string;
  event_id: string;
  channel: MerchChannel;
  cast_id: string | null;
  buyer_name: string;
  buyer_email: string | null;
  payment_method: "online" | "cash";
  payment_status: "pending" | "paid" | "refunded" | "cancelled";
  status: "active" | "cancelled";
  total: number;
  pickup_stage_id: string | null;
  fulfillment_status: "unfulfilled" | "fulfilled";
  fulfilled_at: string | null;
  provider: "stripe" | "mock" | "cash" | null;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  paid_at: string | null;
  expires_at: string | null;
  manage_token: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
  refund_amount: number;
  created_at: string;
}

export type MerchOrderWithItems = MerchOrder & { tk_merch_order_items: MerchOrderItem[] };

export const MERCH_CHANNEL_LABEL: Record<MerchChannel, string> = {
  online: "事前物販",
  door: "当日物販",
};

export const MERCH_BACK_TYPE_LABEL: Record<MerchBackType, string> = {
  none: "バックなし",
  rate: "売上×率",
  fixed: "1点あたり定額",
};

// 購入者が「一般」以外を選ぶか、キャスト個別商品のときに物販バックが発生する
export function backCastOf(product: Pick<MerchProduct, "cast_id">, orderCastId: string | null): string | null {
  return product.cast_id ?? orderCastId ?? null;
}

export function backSnapshotOf(product: MerchBackRule): MerchBackRule | null {
  if (product.back_type === "none") return null;
  return {
    back_type: product.back_type,
    back_rate: product.back_type === "rate" ? Number(product.back_rate ?? 0) : null,
    back_amount: product.back_type === "fixed" ? (product.back_amount ?? 0) : null,
  };
}

export function describeBackRule(rule: MerchBackRule | null): string {
  if (!rule || rule.back_type === "none") return "バックなし";
  if (rule.back_type === "rate") return `売上の${Math.round(Number(rule.back_rate ?? 0) * 1000) / 10}%`;
  return `1点 ¥${(rule.back_amount ?? 0).toLocaleString("ja-JP")}`;
}

// 物販バックの対象となる売上(確定済み = 有効かつ支払済み)
export function isCountedOrder(o: Pick<MerchOrder, "status" | "payment_status">): boolean {
  return o.status === "active" && o.payment_status === "paid";
}

export interface MerchBackSummary {
  amount: number; // 物販バック額
  qty: number; // 帰属する点数(バックなし商品を含む)
  sales: number; // 帰属する売上(バックなし商品を含む)
}

// 明細の集合から物販バックを計算する。率は同じルールの売上をまとめてから1円未満を四捨五入(チケットバックと同じ方式)
export function calcMerchBack(items: Pick<MerchOrderItem, "qty" | "unit_price" | "back_snapshot">[]): MerchBackSummary {
  const groups = new Map<string, { rule: MerchBackRule; qty: number; sales: number }>();
  let qty = 0;
  let sales = 0;
  for (const i of items) {
    qty += i.qty;
    sales += i.qty * i.unit_price;
    if (!i.back_snapshot || i.back_snapshot.back_type === "none") continue;
    const key = JSON.stringify(i.back_snapshot);
    const g = groups.get(key) ?? { rule: i.back_snapshot, qty: 0, sales: 0 };
    g.qty += i.qty;
    g.sales += i.qty * i.unit_price;
    groups.set(key, g);
  }
  let amount = 0;
  for (const g of groups.values()) {
    if (g.rule.back_type === "rate") amount += Math.round(g.sales * Number(g.rule.back_rate ?? 0));
    else if (g.rule.back_type === "fixed") amount += g.qty * (g.rule.back_amount ?? 0);
  }
  return { amount, qty, sales };
}

// キャスト別の物販バック(確定済み注文のみ)
export function merchBackByCast(orders: MerchOrderWithItems[]): Map<string, MerchBackSummary> {
  const itemsByCast = new Map<string, MerchOrderItem[]>();
  for (const o of orders) {
    if (!isCountedOrder(o)) continue;
    for (const i of o.tk_merch_order_items ?? []) {
      if (!i.back_cast_id) continue;
      const list = itemsByCast.get(i.back_cast_id) ?? [];
      list.push(i);
      itemsByCast.set(i.back_cast_id, list);
    }
  }
  const out = new Map<string, MerchBackSummary>();
  for (const [castId, items] of itemsByCast) out.set(castId, calcMerchBack(items));
  return out;
}

export interface MerchSummary {
  sales: number; // 確定売上
  online: number;
  door: number;
  orderCount: number;
  pendingOnline: number; // 決済待ちのオンライン注文額
  toFulfill: number; // 支払済み・未受け渡しの事前物販件数
  backTotal: number; // 物販バック合計
  byProduct: Map<string, { name: string; qty: number; sales: number }>;
}

export function summarizeMerch(orders: MerchOrderWithItems[]): MerchSummary {
  const s: MerchSummary = {
    sales: 0,
    online: 0,
    door: 0,
    orderCount: 0,
    pendingOnline: 0,
    toFulfill: 0,
    backTotal: 0,
    byProduct: new Map(),
  };
  for (const o of orders) {
    if (o.status !== "active") continue;
    if (o.payment_status === "pending") {
      s.pendingOnline += o.total;
      continue;
    }
    if (!isCountedOrder(o)) continue;
    s.sales += o.total;
    s[o.channel] += o.total;
    s.orderCount += 1;
    if (o.channel === "online" && o.fulfillment_status === "unfulfilled") s.toFulfill += 1;
    for (const i of o.tk_merch_order_items ?? []) {
      const p = s.byProduct.get(i.product_id) ?? { name: i.product_name, qty: 0, sales: 0 };
      p.qty += i.qty;
      p.sales += i.qty * i.unit_price;
      s.byProduct.set(i.product_id, p);
    }
  }
  for (const b of merchBackByCast(orders).values()) s.backTotal += b.amount;
  return s;
}

// 画面表示用の注文番号(受付での照合用)
export function merchOrderNo(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

export function itemsLabel(items: Pick<MerchOrderItem, "product_name" | "qty">[]): string {
  return items.map((i) => `${i.product_name}×${i.qty}`).join("、");
}
