"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { audit } from "@/lib/core/session";
import { assertProductionAdmin } from "@/lib/pay/access";
import { BUDGET_TEMPLATE, itemPlannedAmount, type BudgetKind } from "@/lib/pay/budget";

// 公演ごとの主催操作: 予算項目・実績・経費申請の審査・チケットの公演の紐づけ

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}
function intOrNull(fd: FormData, key: string, label: string): number | null {
  const v = str(fd, key).replace(/[,，¥円\s]/g, "");
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label}は0以上の数値で入力してください`);
  return Math.round(n);
}
function numOrNull(fd: FormData, key: string, label: string): number | null {
  const v = str(fd, key).replace(/[,，\s]/g, "");
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label}は0以上の数値で入力してください`);
  return n;
}
function kindOf(fd: FormData): BudgetKind {
  const k = str(fd, "kind");
  if (k !== "income" && k !== "expense") throw new Error("収入/支出の指定が不正です");
  return k;
}

function revalidateProduction(productionId: string) {
  revalidatePath(`/p/${productionId}`);
  revalidatePath(`/p/${productionId}/expenses`);
  revalidatePath(`/p/${productionId}/settlement`);
  revalidatePath("/expenses");
  revalidatePath("/home");
}

// ========== チケットの公演との紐づけ ==========

export async function linkTicketEvent(productionId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const tkEventId = str(formData, "tk_event_id") || null;
  if (tkEventId) {
    // 同じ組織のチケットの公演だけを紐づけられる
    const { data: ev } = await admin.from("tk_events").select("id").eq("id", tkEventId).eq("org_id", production.org_id).maybeSingle();
    if (!ev) throw new Error("この座組のチケットの公演ではありません");
  }
  const { error } = await admin.from("rh_productions").update({ tk_event_id: tkEventId }).eq("id", productionId);
  if (error) throw new Error(error.message);
  await audit("pay.ticket_event_linked", { orgId: production.org_id, actorProfileId: user.id, target: productionId, detail: { tkEventId } });
  revalidateProduction(productionId);
}

// ========== 予算項目 ==========

async function nextItemOrder(productionId: string): Promise<number> {
  const { count } = await supabaseAdmin()
    .from("py_budget_items")
    .select("id", { count: "exact", head: true })
    .eq("production_id", productionId);
  return (count ?? 0) + 1;
}

export async function createBudgetItem(productionId: string, formData: FormData) {
  const { production } = await assertProductionAdmin(productionId);
  const kind = kindOf(formData);
  const unitPrice = intOrNull(formData, "unit_price", "単価");
  const quantity = numOrNull(formData, "quantity", "数量");
  const amount = itemPlannedAmount(unitPrice, quantity, intOrNull(formData, "amount", "予算額") ?? 0);
  const autoSource = str(formData, "auto_source");
  const { error } = await supabaseAdmin()
    .from("py_budget_items")
    .insert({
      org_id: production.org_id,
      production_id: productionId,
      kind,
      category: str(formData, "category") || (kind === "income" ? "その他収入" : "雑費"),
      name: str(formData, "name") || str(formData, "category") || "(名前なし)",
      unit_price: unitPrice,
      quantity,
      amount,
      auto_source: autoSource === "ticket_sales" || autoSource === "cast_guarantee" ? autoSource : null,
      note: str(formData, "note"),
      sort_order: await nextItemOrder(productionId),
    });
  if (error) throw new Error(error.message);
  revalidateProduction(productionId);
}

export async function updateBudgetItem(productionId: string, itemId: string, formData: FormData) {
  await assertProductionAdmin(productionId);
  const unitPrice = intOrNull(formData, "unit_price", "単価");
  const quantity = numOrNull(formData, "quantity", "数量");
  const amount = itemPlannedAmount(unitPrice, quantity, intOrNull(formData, "amount", "予算額") ?? 0);
  const name = str(formData, "name");
  if (!name) throw new Error("項目名を入力してください");
  const { error } = await supabaseAdmin()
    .from("py_budget_items")
    .update({
      name,
      unit_price: unitPrice,
      quantity,
      amount,
      is_closed: formData.get("is_closed") === "on",
      note: str(formData, "note"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", itemId)
    .eq("production_id", productionId);
  if (error) throw new Error(error.message);
  revalidateProduction(productionId);
}

export async function deleteBudgetItem(productionId: string, itemId: string) {
  await assertProductionAdmin(productionId);
  // 紐づく実績・経費申請は「予算外」として残る(on delete set null)
  const { error } = await supabaseAdmin().from("py_budget_items").delete().eq("id", itemId).eq("production_id", productionId);
  if (error) throw new Error(error.message);
  revalidateProduction(productionId);
}

export async function applyBudgetTemplate(productionId: string) {
  const { production } = await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const { count } = await admin.from("py_budget_items").select("id", { count: "exact", head: true }).eq("production_id", productionId);
  if ((count ?? 0) > 0) throw new Error("予算項目が既にあるためテンプレートは適用できません");

  // チケット収入の想定単価: チケットの公演に紐づいていれば席種の最安価格を初期値にする
  let defaultPrice: number | null = null;
  if (production.tk_event_id) {
    const { data: seatClasses } = await admin.from("tk_seat_classes").select("price").eq("event_id", production.tk_event_id);
    const prices = (seatClasses ?? []).map((s) => s.price as number).filter((p) => p > 0);
    defaultPrice = prices.length ? Math.min(...prices) : null;
  }

  const rows = BUDGET_TEMPLATE.map((t, i) => ({
    org_id: production.org_id,
    production_id: productionId,
    kind: t.kind,
    category: t.category,
    name: t.name,
    auto_source: t.auto_source ?? null,
    unit_price: t.auto_source === "ticket_sales" ? defaultPrice : null,
    quantity: t.auto_source === "ticket_sales" && defaultPrice ? 0 : null,
    amount: 0,
    sort_order: i + 1,
  }));
  const { error } = await admin.from("py_budget_items").insert(rows);
  if (error) throw new Error(error.message);
  revalidateProduction(productionId);
}

// ========== 実績(入出金) ==========

export async function addActualEntry(productionId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const amount = intOrNull(formData, "amount", "金額");
  if (!amount || amount <= 0) throw new Error("金額を入力してください");
  const budgetItemId = str(formData, "budget_item_id") || null;

  let kind: BudgetKind;
  let category: string;
  if (budgetItemId) {
    const { data: item } = await admin
      .from("py_budget_items")
      .select("kind, category")
      .eq("id", budgetItemId)
      .eq("production_id", productionId)
      .maybeSingle();
    if (!item) throw new Error("予算項目が見つかりません");
    kind = item.kind as BudgetKind;
    category = item.category;
  } else {
    kind = kindOf(formData);
    category = str(formData, "category") || (kind === "income" ? "その他収入" : "雑費");
  }

  const { error } = await admin.from("py_actual_entries").insert({
    org_id: production.org_id,
    production_id: productionId,
    budget_item_id: budgetItemId,
    kind,
    category,
    description: str(formData, "description"),
    counterparty: str(formData, "counterparty"),
    amount,
    occurred_on: str(formData, "occurred_on") || new Date().toISOString().slice(0, 10),
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
  revalidateProduction(productionId);
}

export async function deleteActualEntry(productionId: string, entryId: string) {
  await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const { data: entry } = await admin
    .from("py_actual_entries")
    .select("expense_claim_id")
    .eq("id", entryId)
    .eq("production_id", productionId)
    .maybeSingle();
  if (!entry) return;
  if (entry.expense_claim_id) throw new Error("経費精算から計上された実績は、経費の承認画面で承認を取り消してください");
  await admin.from("py_actual_entries").delete().eq("id", entryId).eq("production_id", productionId);
  revalidateProduction(productionId);
}

// ========== 経費申請の審査 ==========

async function loadClaim(productionId: string, claimId: string) {
  const { data: claim } = await supabaseAdmin()
    .from("py_expense_claims")
    .select("*")
    .eq("id", claimId)
    .eq("production_id", productionId)
    .maybeSingle();
  if (!claim) throw new Error("申請が見つかりません");
  return claim;
}

export async function approveClaim(productionId: string, claimId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const claim = await loadClaim(productionId, claimId);
  if (claim.status !== "pending") throw new Error("承認待ちの申請ではありません");

  const budgetItemId = str(formData, "budget_item_id") || null;
  if (budgetItemId) {
    const { data: item } = await admin
      .from("py_budget_items")
      .select("id")
      .eq("id", budgetItemId)
      .eq("production_id", productionId)
      .eq("kind", "expense")
      .maybeSingle();
    if (!item) throw new Error("予算項目が不正です");
  }

  // 状態遷移は pending の行に限定(二重承認の防止)
  const now = new Date().toISOString();
  const { data: updated, error } = await admin
    .from("py_expense_claims")
    .update({
      status: "approved",
      budget_item_id: budgetItemId,
      reviewed_by: user.id,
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
  const { error: entryErr } = await admin.from("py_actual_entries").insert({
    org_id: production.org_id,
    production_id: productionId,
    budget_item_id: budgetItemId,
    kind: "expense",
    category: claim.category,
    description: `[経費精算] ${claim.description}(${claim.claimant_name})`,
    counterparty: claim.payee,
    amount: claim.amount,
    occurred_on: claim.spent_on,
    expense_claim_id: claim.id,
    created_by: user.id,
  });
  if (entryErr) {
    await admin.from("py_expense_claims").update({ status: "pending", reviewed_by: null, reviewed_at: null }).eq("id", claimId);
    throw new Error(entryErr.message);
  }
  await audit("pay.expense_claim.approve", { orgId: production.org_id, actorProfileId: user.id, target: claimId, detail: { amount: claim.amount } });
  revalidateProduction(productionId);
}

export async function rejectClaim(productionId: string, claimId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  const claim = await loadClaim(productionId, claimId);
  if (claim.status !== "pending") throw new Error("承認待ちの申請ではありません");
  const comment = str(formData, "comment");
  if (!comment) throw new Error("却下の理由を入力してください");
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin()
    .from("py_expense_claims")
    .update({ status: "rejected", reviewed_by: user.id, reviewed_at: now, review_comment: comment, updated_at: now })
    .eq("id", claimId)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  await audit("pay.expense_claim.reject", { orgId: production.org_id, actorProfileId: user.id, target: claimId, detail: { comment } });
  revalidateProduction(productionId);
}

// 承認の取り消し(未精算のもののみ)→ 承認待ちに戻し、計上した実績を削除
export async function revertClaimApproval(productionId: string, claimId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const claim = await loadClaim(productionId, claimId);
  if (claim.status !== "approved" && claim.status !== "rejected") {
    throw new Error("取り消せるのは承認済み(未精算)か却下の申請だけです");
  }
  // 確定済みの精算書に含まれている申請は、精算書の確定を取り消してから
  const { data: inSettlement } = await admin
    .from("py_settlements")
    .select("id")
    .eq("production_id", productionId)
    .contains("claim_ids", [claimId])
    .limit(1);
  if (inSettlement?.length) throw new Error("この申請は確定済みの精算書に含まれています。座組精算で確定を取り消してから操作してください");

  const { data: updated, error } = await admin
    .from("py_expense_claims")
    .update({ status: "pending", reviewed_by: null, reviewed_at: null, review_comment: "", updated_at: new Date().toISOString() })
    .eq("id", claimId)
    .eq("status", claim.status)
    .select("id");
  if (error) throw new Error(error.message);
  if (!updated?.length) throw new Error("他の操作で状態が変わりました。再読み込みしてください");
  await admin.from("py_actual_entries").delete().eq("expense_claim_id", claimId);
  await audit("pay.expense_claim.revert", { orgId: production.org_id, actorProfileId: user.id, target: claimId, detail: { from: claim.status } });
  revalidateProduction(productionId);
}

export async function markClaimReimbursed(productionId: string, claimId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const claim = await loadClaim(productionId, claimId);
  if (claim.status !== "approved") throw new Error("承認済みの申請だけを精算済みにできます");
  const { data: inSettlement } = await admin
    .from("py_settlements")
    .select("id")
    .eq("production_id", productionId)
    .eq("status", "confirmed")
    .contains("claim_ids", [claimId])
    .limit(1);
  if (inSettlement?.length) throw new Error("この申請は確定済みの精算書に含まれています。座組精算で精算完了にすると、あわせて精算済みになります");
  const now = new Date().toISOString();
  const { error } = await admin
    .from("py_expense_claims")
    .update({ status: "reimbursed", reimbursed_by: user.id, reimbursed_at: now, updated_at: now })
    .eq("id", claimId)
    .eq("status", "approved");
  if (error) throw new Error(error.message);
  await audit("pay.expense_claim.reimburse", { orgId: production.org_id, actorProfileId: user.id, target: claimId, detail: { amount: claim.amount } });
  revalidateProduction(productionId);
}
