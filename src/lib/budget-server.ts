import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { calcGuarantee, type SoldUnit } from "@/lib/guarantee";
import { loadMerchBackByCast } from "@/lib/merch-server";
import {
  summarizeBudget,
  type ActualEntry,
  type AutoActuals,
  type BudgetItem,
  type BudgetSummary,
} from "@/lib/budget";

// 物販の連動値(確定売上・物販バック)。座組物販画面と同じ基準(有効かつ支払済み)
async function loadMerchActuals(eventId: string): Promise<{ merch_sales: number; merch_back: number }> {
  const [{ data: orders }, backByCast] = await Promise.all([
    supabaseAdmin()
      .from("tk_merch_orders")
      .select("total")
      .eq("event_id", eventId)
      .eq("status", "active")
      .eq("payment_status", "paid"),
    loadMerchBackByCast(eventId),
  ]);
  let back = 0;
  for (const b of backByCast.values()) back += b.amount;
  return { merch_sales: (orders ?? []).reduce((s, o) => s + o.total, 0), merch_back: back };
}

// チケット領域・物販からの連動値。admin画面の売上サマリと同じ基準。
export async function loadAutoActuals(eventId: string): Promise<AutoActuals> {
  const merch = await loadMerchActuals(eventId);
  return { ...(await loadTicketActuals(eventId)), ...merch };
}

// チケット領域からの連動値(確定売上・キャストギャラ見込み)
async function loadTicketActuals(eventId: string): Promise<{ ticket_sales: number; cast_guarantee: number }> {
  const admin = supabaseAdmin();
  const { data: stages } = await admin.from("tk_stages").select("id").eq("event_id", eventId);
  const stageIds = (stages ?? []).map((s) => s.id);
  if (stageIds.length === 0) return { ticket_sales: 0, cast_guarantee: 0 };

  const { data: orders } = await admin
    .from("tk_orders")
    .select("cast_id, total, status, payment_status, tk_order_items(qty, unit_price, guarantee_snapshot)")
    .in("stage_id", stageIds)
    .eq("status", "active")
    .eq("payment_status", "paid");

  let ticketSales = 0;
  const unitsByCast = new Map<string, SoldUnit[]>();
  for (const o of orders ?? []) {
    ticketSales += o.total;
    if (!o.cast_id) continue;
    const units = unitsByCast.get(o.cast_id) ?? [];
    for (const item of (o.tk_order_items ?? []) as {
      qty: number;
      unit_price: number;
      guarantee_snapshot: SoldUnit["snapshot"];
    }[]) {
      for (let i = 0; i < item.qty; i++) units.push({ unitPrice: item.unit_price, snapshot: item.guarantee_snapshot });
    }
    unitsByCast.set(o.cast_id, units);
  }
  let guarantee = 0;
  for (const units of unitsByCast.values()) guarantee += calcGuarantee(units);
  return { ticket_sales: ticketSales, cast_guarantee: guarantee };
}

export interface EventBudgetData {
  items: BudgetItem[];
  entries: (ActualEntry & {
    description: string;
    counterparty: string;
    occurred_on: string;
    expense_claim_id: string | null;
    created_at: string;
  })[];
  pendingClaimCount: number;
  summary: BudgetSummary;
}

export async function loadEventBudget(eventId: string): Promise<EventBudgetData> {
  const admin = supabaseAdmin();
  const [{ data: items }, { data: entries }, { data: pending }, auto] = await Promise.all([
    admin.from("tk_budget_items").select("*").eq("event_id", eventId).order("sort_order"),
    admin
      .from("tk_actual_entries")
      .select("*")
      .eq("event_id", eventId)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false }),
    admin.from("tk_expense_claims").select("amount, category").eq("event_id", eventId).eq("status", "pending"),
    loadAutoActuals(eventId),
  ]);
  const normItems: BudgetItem[] = (items ?? []).map((i) => ({
    ...i,
    quantity: i.quantity == null ? null : Number(i.quantity),
  }));
  return {
    items: normItems,
    entries: entries ?? [],
    pendingClaimCount: (pending ?? []).length,
    summary: summarizeBudget(normItems, entries ?? [], pending ?? [], auto),
  };
}
