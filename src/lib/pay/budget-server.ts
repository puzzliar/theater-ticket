import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { calcGuarantee, type SoldUnit } from "@/lib/guarantee";
import {
  summarizeBudget,
  type ActualEntry,
  type AutoActuals,
  type BudgetItem,
  type BudgetSummary,
} from "@/lib/pay/budget";
import type { PayProduction } from "@/lib/pay/access";

// ZAGUMIチケットからの連動値(確定売上・チケットバック見込み)。チケットの管理画面の売上サマリと同じ基準。
// 公演がチケットの公演に紐づいていなければ 0
export async function loadAutoActuals(tkEventId: string | null): Promise<AutoActuals> {
  if (!tkEventId) return { ticket_sales: 0, cast_guarantee: 0 };
  const admin = supabaseAdmin();
  const { data: stages } = await admin.from("tk_stages").select("id").eq("event_id", tkEventId);
  const stageIds = (stages ?? []).map((s) => s.id);
  if (stageIds.length === 0) return { ticket_sales: 0, cast_guarantee: 0 };

  const { data: orders } = await admin
    .from("tk_orders")
    .select("cast_id, total, tk_order_items(qty, unit_price, guarantee_snapshot)")
    .in("stage_id", stageIds)
    .eq("status", "active")
    .eq("payment_status", "paid");

  let ticketSales = 0;
  const unitsByCast = new Map<string, SoldUnit[]>();
  for (const o of orders ?? []) {
    ticketSales += o.total;
    if (!o.cast_id) continue;
    const units = unitsByCast.get(o.cast_id) ?? [];
    for (const item of (o.tk_order_items ?? []) as { qty: number; unit_price: number; guarantee_snapshot: SoldUnit["snapshot"] }[]) {
      for (let i = 0; i < item.qty; i++) units.push({ unitPrice: item.unit_price, snapshot: item.guarantee_snapshot });
    }
    unitsByCast.set(o.cast_id, units);
  }
  let guarantee = 0;
  for (const units of unitsByCast.values()) guarantee += calcGuarantee(units);
  return { ticket_sales: ticketSales, cast_guarantee: guarantee };
}

export type ActualEntryRow = ActualEntry & {
  description: string;
  counterparty: string;
  occurred_on: string;
  expense_claim_id: string | null;
  created_at: string;
};

export interface ProductionBudgetData {
  items: BudgetItem[];
  entries: ActualEntryRow[];
  pendingClaimCount: number;
  summary: BudgetSummary;
  ticketLinked: boolean;
}

export async function loadProductionBudget(production: PayProduction): Promise<ProductionBudgetData> {
  const admin = supabaseAdmin();
  const [{ data: items }, { data: entries }, { data: pending }, auto] = await Promise.all([
    admin.from("py_budget_items").select("*").eq("production_id", production.id).order("sort_order"),
    admin
      .from("py_actual_entries")
      .select("*")
      .eq("production_id", production.id)
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false }),
    admin.from("py_expense_claims").select("amount, category").eq("production_id", production.id).eq("status", "pending"),
    loadAutoActuals(production.tk_event_id),
  ]);
  const normItems: BudgetItem[] = (items ?? []).map((i) => ({ ...i, quantity: i.quantity == null ? null : Number(i.quantity) }));
  return {
    items: normItems,
    entries: (entries ?? []) as ActualEntryRow[],
    pendingClaimCount: (pending ?? []).length,
    summary: summarizeBudget(normItems, entries ?? [], pending ?? [], auto),
    ticketLinked: Boolean(production.tk_event_id),
  };
}

// 紐づけ候補: 同じ組織の ZAGUMIチケットの公演(他団体の公演は出さない)
export async function listLinkableTicketEvents(orgId: string): Promise<{ id: string; name: string }[]> {
  const { data } = await supabaseAdmin()
    .from("tk_events")
    .select("id, name")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });
  return data ?? [];
}

export async function ticketEventName(tkEventId: string | null): Promise<string | null> {
  if (!tkEventId) return null;
  const { data } = await supabaseAdmin().from("tk_events").select("name").eq("id", tkEventId).maybeSingle();
  return data?.name ?? null;
}

// 領収書(非公開バケット)
export const RECEIPT_BUCKET = "py-receipts";

export async function receiptSignedUrl(path: string, seconds = 300): Promise<string | null> {
  const { data } = await supabaseAdmin().storage.from(RECEIPT_BUCKET).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}
