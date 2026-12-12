"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ORG_ID } from "@/lib/constants";
import { BUDGET_TEMPLATE, itemPlannedAmount, type BudgetKind } from "@/lib/budget";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}
function intOrNull(fd: FormData, key: string): number | null {
  const v = str(fd, key).replace(/[,，¥円]/g, "");
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${key} の値が不正です`);
  return Math.round(n);
}
function numOrNull(fd: FormData, key: string): number | null {
  const v = str(fd, key).replace(/[,，]/g, "");
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${key} の値が不正です`);
  return n;
}
function kindOf(fd: FormData): BudgetKind {
  const k = str(fd, "kind");
  if (k !== "income" && k !== "expense") throw new Error("収入/支出の指定が不正です");
  return k;
}

async function audit(actor: string, action: string, table: string, id: string, detail: Record<string, unknown>) {
  await supabaseAdmin().from("tk_audit_logs").insert({
    org_id: ORG_ID,
    actor_user_id: actor,
    action,
    target_table: table,
    target_id: id,
    detail,
  });
}

function revalidateBudget(eventId: string) {
  revalidatePath(`/admin/e/${eventId}/budget`);
  revalidatePath("/admin/expenses");
  revalidatePath("/expenses");
}

// ========== 予算項目 ==========

export async function createBudgetItem(eventId: string, formData: FormData) {
  await requireRole("admin");
  const admin = supabaseAdmin();
  const kind = kindOf(formData);
  const unitPrice = intOrNull(formData, "unit_price");
  const quantity = numOrNull(formData, "quantity");
  const amount = itemPlannedAmount(unitPrice, quantity, intOrNull(formData, "amount") ?? 0);
  const autoSource = str(formData, "auto_source");
  const { count } = await admin
    .from("tk_budget_items")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  const { error } = await admin.from("tk_budget_items").insert({
    org_id: ORG_ID,
    event_id: eventId,
    kind,
    category: str(formData, "category") || (kind === "income" ? "その他収入" : "雑費"),
    name: str(formData, "name") || str(formData, "category"),
    unit_price: unitPrice,
    quantity,
    amount,
    auto_source: autoSource === "ticket_sales" || autoSource === "cast_guarantee" ? autoSource : null,
    note: str(formData, "note"),
    sort_order: (count ?? 0) + 1,
  });
  if (error) throw new Error(error.message);
  revalidateBudget(eventId);
}

export async function updateBudgetItem(eventId: string, itemId: string, formData: FormData) {
  await requireRole("admin");
  const unitPrice = intOrNull(formData, "unit_price");
  const quantity = numOrNull(formData, "quantity");
  const amount = itemPlannedAmount(unitPrice, quantity, intOrNull(formData, "amount") ?? 0);
  const { error } = await supabaseAdmin()
    .from("tk_budget_items")
    .update({
      name: str(formData, "name"),
      unit_price: unitPrice,
      quantity,
      amount,
      is_closed: formData.get("is_closed") === "on",
      note: str(formData, "note"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", itemId)
    .eq("event_id", eventId);
  if (error) throw new Error(error.message);
  revalidateBudget(eventId);
}

export async function deleteBudgetItem(eventId: string, itemId: string) {
  await requireRole("admin");
  // 紐づく実績・経費申請は「予算外」として残る(on delete set null)
  const { error } = await supabaseAdmin()
    .from("tk_budget_items")
    .delete()
    .eq("id", itemId)
    .eq("event_id", eventId);
  if (error) throw new Error(error.message);
  revalidateBudget(eventId);
}

export async function applyBudgetTemplate(eventId: string) {
  await requireRole("admin");
  const admin = supabaseAdmin();
  const { count } = await admin
    .from("tk_budget_items")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  if ((count ?? 0) > 0) throw new Error("予算項目が既にあるためテンプレートは適用できません");

  // チケット収入は席種の最安価格を想定単価の初期値にする
  const { data: seatClasses } = await admin.from("tk_seat_classes").select("price").eq("event_id", eventId);
  const prices = (seatClasses ?? []).map((s) => s.price).filter((p) => p > 0);
  const defaultPrice = prices.length ? Math.min(...prices) : null;

  const rows = BUDGET_TEMPLATE.map((t, i) => ({
    org_id: ORG_ID,
    event_id: eventId,
    kind: t.kind,
    category: t.category,
    name: t.name,
    auto_source: t.auto_source ?? null,
    unit_price: t.auto_source === "ticket_sales" ? defaultPrice : null,
    quantity: t.auto_source === "ticket_sales" && defaultPrice ? 0 : null,
    amount: 0,
    sort_order: i + 1,
  }));
  const { error } = await admin.from("tk_budget_items").insert(rows);
  if (error) throw new Error(error.message);
  revalidateBudget(eventId);
}

// ========== 実績(入出金) ==========

export async function addActualEntry(eventId: string, formData: FormData) {
  const user = await requireRole("admin");
  const admin = supabaseAdmin();
  const amount = intOrNull(formData, "amount");
  if (!amount || amount <= 0) throw new Error("金額を入力してください");
  const budgetItemId = str(formData, "budget_item_id") || null;

  let kind: BudgetKind;
  let category: string;
  if (budgetItemId) {
    const { data: item } = await admin
      .from("tk_budget_items")
      .select("kind, category")
      .eq("id", budgetItemId)
      .eq("event_id", eventId)
      .maybeSingle();
    if (!item) throw new Error("予算項目が見つかりません");
    kind = item.kind;
    category = item.category;
  } else {
    kind = kindOf(formData);
    category = str(formData, "category") || (kind === "income" ? "その他収入" : "雑費");
  }

  const { error } = await admin.from("tk_actual_entries").insert({
    org_id: ORG_ID,
    event_id: eventId,
    budget_item_id: budgetItemId,
    kind,
    category,
    description: str(formData, "description"),
    counterparty: str(formData, "counterparty"),
    amount,
    occurred_on: str(formData, "occurred_on") || new Date().toISOString().slice(0, 10),
    created_by: user.userId,
  });
  if (error) throw new Error(error.message);
  revalidateBudget(eventId);
}

export async function deleteActualEntry(eventId: string, entryId: string) {
  await requireRole("admin");
  const admin = supabaseAdmin();
  const { data: entry } = await admin
    .from("tk_actual_entries")
    .select("expense_claim_id")
    .eq("id", entryId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!entry) return;
  if (entry.expense_claim_id) {
    throw new Error("経費精算から計上された実績は、経費精算画面で承認を取り消してください");
  }
  await admin.from("tk_actual_entries").delete().eq("id", entryId);
  revalidateBudget(eventId);
}

// ========== 経費精算の審査 ==========

async function loadClaim(claimId: string) {
  const { data: claim } = await supabaseAdmin()
    .from("tk_expense_claims")
    .select("*")
    .eq("id", claimId)
    .maybeSingle();
  if (!claim) throw new Error("申請が見つかりません");
  return claim;
}

export async function approveClaim(claimId: string, formData: FormData) {
  const user = await requireRole("admin");
  const admin = supabaseAdmin();
  const claim = await loadClaim(claimId);
  if (claim.status !== "pending") throw new Error("承認待ちの申請ではありません");

  const budgetItemId = str(formData, "budget_item_id") || null;
  if (budgetItemId) {
    const { data: item } = await admin
      .from("tk_budget_items")
      .select("id")
      .eq("id", budgetItemId)
      .eq("event_id", claim.event_id)
      .eq("kind", "expense")
      .maybeSingle();
    if (!item) throw new Error("予算項目が不正です");
  }

  // 状態遷移は pending の行に限定(二重承認の防止)
  const now = new Date().toISOString();
  const { data: updated, error } = await admin
    .from("tk_expense_claims")
    .update({
      status: "approved",
      budget_item_id: budgetItemId,
      reviewed_by: user.userId,
      reviewed_at: now,
      review_comment: str(formData, "comment"),
      updated_at: now,
    })
    .eq("id", claimId)
    .eq("status", "pending")
    .select("id");
  if (error) throw new Error(error.message);
  if (!updated?.length) throw new Error("他の操作で状態が変わりました。再読み込みしてください");

  // 承認した経費を実績(支出)に計上
  const { error: entryErr } = await admin.from("tk_actual_entries").insert({
    org_id: ORG_ID,
    event_id: claim.event_id,
    budget_item_id: budgetItemId,
    kind: "expense",
    category: claim.category,
    description: `[経費精算] ${claim.description}(${claim.claimant_name})`,
    counterparty: claim.payee,
    amount: claim.amount,
    occurred_on: claim.spent_on,
    expense_claim_id: claim.id,
    created_by: user.userId,
  });
  if (entryErr) {
    await admin.from("tk_expense_claims").update({ status: "pending", reviewed_by: null, reviewed_at: null }).eq("id", claimId);
    throw new Error(entryErr.message);
  }
  await audit(user.userId, "expense_claim.approve", "tk_expense_claims", claimId, { amount: claim.amount });
  revalidateBudget(claim.event_id);
}

export async function rejectClaim(claimId: string, formData: FormData) {
  const user = await requireRole("admin");
  const claim = await loadClaim(claimId);
  if (claim.status !== "pending") throw new Error("承認待ちの申請ではありません");
  const comment = str(formData, "comment");
  if (!comment) throw new Error("却下理由を入力してください");
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin()
    .from("tk_expense_claims")
    .update({ status: "rejected", reviewed_by: user.userId, reviewed_at: now, review_comment: comment, updated_at: now })
    .eq("id", claimId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  await audit(user.userId, "expense_claim.reject", "tk_expense_claims", claimId, { comment });
  revalidateBudget(claim.event_id);
}

// 承認の取り消し(未精算のもののみ)→ 承認待ちに戻し、計上した実績を削除
export async function revertClaimApproval(claimId: string) {
  const user = await requireRole("admin");
  const admin = supabaseAdmin();
  const claim = await loadClaim(claimId);
  if (claim.status !== "approved" && claim.status !== "rejected") {
    throw new Error("取り消せるのは承認済み(未精算)または却下の申請のみです");
  }
  await admin.from("tk_actual_entries").delete().eq("expense_claim_id", claimId);
  const { error } = await admin
    .from("tk_expense_claims")
    .update({
      status: "pending",
      reviewed_by: null,
      reviewed_at: null,
      review_comment: "",
      updated_at: new Date().toISOString(),
    })
    .eq("id", claimId);
  if (error) throw new Error(error.message);
  await audit(user.userId, "expense_claim.revert", "tk_expense_claims", claimId, { from: claim.status });
  revalidateBudget(claim.event_id);
}

export async function markClaimReimbursed(claimId: string) {
  const user = await requireRole("admin");
  const claim = await loadClaim(claimId);
  if (claim.status !== "approved") throw new Error("承認済みの申請のみ精算済みにできます");
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin()
    .from("tk_expense_claims")
    .update({ status: "reimbursed", reimbursed_by: user.userId, reimbursed_at: now, updated_at: now })
    .eq("id", claimId)
    .eq("status", "approved");
  if (error) throw new Error(error.message);
  await audit(user.userId, "expense_claim.reimburse", "tk_expense_claims", claimId, { amount: claim.amount });
  revalidateBudget(claim.event_id);
}
