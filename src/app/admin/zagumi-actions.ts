"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ORG_ID } from "@/lib/constants";
import { loadZagumi } from "@/lib/zagumi-server";
import { ZAGUMI_CALC_VERSION, type LineKind } from "@/lib/zagumi";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}
function yenInt(fd: FormData, key: string, label: string): number {
  const v = str(fd, key).replace(/[,，¥円\s]/g, "");
  if (v === "") return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) throw new Error(`${label}は0以上の整数(円)で入力してください`);
  return n;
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

function revalidateZagumi(eventId: string) {
  revalidatePath(`/admin/e/${eventId}/zagumi`);
  revalidatePath("/settlements");
  revalidatePath("/admin/expenses");
  revalidatePath("/expenses");
  revalidatePath(`/admin/e/${eventId}/budget`);
}

async function loadMember(eventId: string, memberId: string) {
  const admin = supabaseAdmin();
  const { data: member } = await admin
    .from("tk_zagumi_members")
    .select("*")
    .eq("id", memberId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!member) throw new Error("座組メンバーが見つかりません");
  const { data: settlement } = await admin
    .from("tk_zagumi_settlements")
    .select("id, status")
    .eq("member_id", memberId)
    .maybeSingle();
  return { member, settlement };
}

// 精算完了後は明細を変えられない(精算書と実際の支払いを一致させるため)
async function assertEditable(eventId: string, memberId: string) {
  const { member, settlement } = await loadMember(eventId, memberId);
  if (settlement?.status === "paid") throw new Error("精算完了済みのメンバーは変更できません");
  return member;
}

async function nextSortOrder(eventId: string): Promise<number> {
  const { count } = await supabaseAdmin()
    .from("tk_zagumi_members")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  return (count ?? 0) + 1;
}

// ========== メンバー ==========

// 公演のキャストのうち座組に未登録の人を一括で取り込む
export async function syncCastMembers(eventId: string) {
  const user = await requireRole("admin");
  const admin = supabaseAdmin();
  const [{ data: casts }, { data: members }] = await Promise.all([
    admin.from("tk_casts").select("id, name").eq("event_id", eventId).order("name"),
    admin.from("tk_zagumi_members").select("cast_id").eq("event_id", eventId),
  ]);
  const have = new Set((members ?? []).map((m) => m.cast_id));
  const missing = (casts ?? []).filter((c) => !have.has(c.id));
  if (missing.length === 0) return;
  const base = await nextSortOrder(eventId);
  const { error } = await admin.from("tk_zagumi_members").insert(
    missing.map((c, i) => ({
      org_id: ORG_ID,
      event_id: eventId,
      cast_id: c.id,
      name: c.name,
      role_label: "出演",
      sort_order: base + i,
    })),
  );
  // 同時操作で一意制約に当たった場合は既に取り込まれているので無視
  if (error && error.code !== "23505") throw new Error(error.message);
  await audit(user.userId, "zagumi.members_synced", "tk_events", eventId, { count: missing.length });
  revalidateZagumi(eventId);
}

export async function addStaffMember(eventId: string, formData: FormData) {
  const user = await requireRole("admin");
  const name = str(formData, "name");
  if (!name) throw new Error("名前を入力してください");
  const userId = str(formData, "user_id") || null;
  const { data, error } = await supabaseAdmin()
    .from("tk_zagumi_members")
    .insert({
      org_id: ORG_ID,
      event_id: eventId,
      user_id: userId,
      name,
      role_label: str(formData, "role_label"),
      base_fee: yenInt(formData, "base_fee", "固定ギャラ"),
      withholding: formData.get("withholding") === "on",
      note: str(formData, "note"),
      sort_order: await nextSortOrder(eventId),
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") throw new Error("このアカウントは既に座組に登録されています");
    throw new Error(error.message);
  }
  await audit(user.userId, "zagumi.member_added", "tk_zagumi_members", data.id, { name });
  revalidateZagumi(eventId);
}

// 座組未登録の経費申請者をメンバーとして追加
export async function addClaimantAsMember(eventId: string, userId: string, name: string) {
  const user = await requireRole("admin");
  const { data, error } = await supabaseAdmin()
    .from("tk_zagumi_members")
    .insert({
      org_id: ORG_ID,
      event_id: eventId,
      user_id: userId,
      name: name || "(名前未設定)",
      role_label: "スタッフ",
      sort_order: await nextSortOrder(eventId),
    })
    .select("id")
    .single();
  if (error && error.code !== "23505") throw new Error(error.message);
  if (data) await audit(user.userId, "zagumi.member_added", "tk_zagumi_members", data.id, { name, from: "claimant" });
  revalidateZagumi(eventId);
}

export async function updateMember(eventId: string, memberId: string, formData: FormData) {
  const user = await requireRole("admin");
  const member = await assertEditable(eventId, memberId);
  const patch: Record<string, unknown> = {
    role_label: str(formData, "role_label"),
    base_fee: yenInt(formData, "base_fee", "固定ギャラ"),
    withholding: formData.get("withholding") === "on",
    note: str(formData, "note"),
    updated_at: new Date().toISOString(),
  };
  // キャストの名前・アカウントはキャストマスタに従う。スタッフのみ編集可
  if (!member.cast_id) {
    const name = str(formData, "name");
    if (!name) throw new Error("名前を入力してください");
    patch.name = name;
    patch.user_id = str(formData, "user_id") || null;
  }
  const { error } = await supabaseAdmin().from("tk_zagumi_members").update(patch).eq("id", memberId);
  if (error) {
    if (error.code === "23505") throw new Error("このアカウントは既に座組に登録されています");
    throw new Error(error.message);
  }
  await audit(user.userId, "zagumi.member_updated", "tk_zagumi_members", memberId, {
    base_fee: patch.base_fee,
    withholding: patch.withholding,
  });
  revalidateZagumi(eventId);
}

export async function deleteMember(eventId: string, memberId: string) {
  const user = await requireRole("admin");
  const { member, settlement } = await loadMember(eventId, memberId);
  if (settlement) throw new Error("精算書を確定済みのメンバーは削除できません。先に確定を取り消してください");
  const { error } = await supabaseAdmin().from("tk_zagumi_members").delete().eq("id", memberId);
  if (error) throw new Error(error.message);
  await audit(user.userId, "zagumi.member_deleted", "tk_zagumi_members", memberId, { name: member.name });
  revalidateZagumi(eventId);
}

// ========== 調整明細 ==========

export async function addAdjustment(eventId: string, memberId: string, formData: FormData) {
  const user = await requireRole("admin");
  await assertEditable(eventId, memberId);
  const kind = str(formData, "kind") as LineKind;
  if (!["fee", "reimbursement", "deduction"].includes(kind)) throw new Error("区分が不正です");
  const label = str(formData, "label");
  if (!label) throw new Error("項目名を入力してください");
  const amount = yenInt(formData, "amount", "金額");
  if (amount <= 0) throw new Error("金額を入力してください");
  const { data, error } = await supabaseAdmin()
    .from("tk_zagumi_adjustments")
    .insert({
      org_id: ORG_ID,
      event_id: eventId,
      member_id: memberId,
      kind,
      label,
      amount,
      note: str(formData, "note"),
      created_by: user.userId,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await audit(user.userId, "zagumi.adjustment_added", "tk_zagumi_adjustments", data.id, { memberId, kind, label, amount });
  revalidateZagumi(eventId);
}

export async function deleteAdjustment(eventId: string, memberId: string, adjustmentId: string) {
  const user = await requireRole("admin");
  await assertEditable(eventId, memberId);
  const { error } = await supabaseAdmin()
    .from("tk_zagumi_adjustments")
    .delete()
    .eq("id", adjustmentId)
    .eq("member_id", memberId);
  if (error) throw new Error(error.message);
  await audit(user.userId, "zagumi.adjustment_deleted", "tk_zagumi_adjustments", adjustmentId, { memberId });
  revalidateZagumi(eventId);
}

// ========== 精算書の確定・取り消し・完了 ==========

// 現在の計算結果を精算書として確定(スナップショット保存)。確定済み(未完了)なら最新の計算で再確定
export async function confirmSettlement(eventId: string, memberId: string) {
  const user = await requireRole("admin");
  const data = await loadZagumi(eventId);
  const view = data?.members.find((m) => m.member.id === memberId);
  if (!view) throw new Error("座組メンバーが見つかりません");
  if (view.settlement?.status === "paid") throw new Error("精算完了済みです");

  const { lines, totals } = view.draft;
  const row = {
    org_id: ORG_ID,
    event_id: eventId,
    member_id: memberId,
    status: "confirmed" as const,
    calc_version: ZAGUMI_CALC_VERSION,
    member_name: view.member.name,
    role_label: view.member.role_label,
    lines,
    gross_fee: totals.grossFee,
    withholding_tax: totals.withholdingTax,
    reimbursement: totals.reimbursement,
    deduction: totals.deduction,
    net_amount: totals.net,
    claim_ids: view.input.claims.map((c) => c.id),
    order_ids: view.input.castPaidOrders.map((o) => o.id),
    confirmed_by: user.userId,
    confirmed_at: new Date().toISOString(),
  };

  const admin = supabaseAdmin();
  if (view.settlement) {
    const { data: updated, error } = await admin
      .from("tk_zagumi_settlements")
      .update(row)
      .eq("id", view.settlement.id)
      .eq("status", "confirmed")
      .select("id");
    if (error) throw new Error(error.message);
    if (!updated?.length) throw new Error("他の操作で状態が変わりました。再読み込みしてください");
    await audit(user.userId, "zagumi.settlement_reconfirmed", "tk_zagumi_settlements", view.settlement.id, { net: totals.net });
  } else {
    const { data: inserted, error } = await admin.from("tk_zagumi_settlements").insert(row).select("id").single();
    if (error) {
      if (error.code === "23505") throw new Error("既に確定されています。再読み込みしてください");
      throw new Error(error.message);
    }
    await audit(user.userId, "zagumi.settlement_confirmed", "tk_zagumi_settlements", inserted.id, { net: totals.net });
  }
  revalidateZagumi(eventId);
}

// 確定の取り消し(精算完了前のみ)
export async function unconfirmSettlement(eventId: string, memberId: string) {
  const user = await requireRole("admin");
  const { data: deleted, error } = await supabaseAdmin()
    .from("tk_zagumi_settlements")
    .delete()
    .eq("member_id", memberId)
    .eq("event_id", eventId)
    .eq("status", "confirmed")
    .select("id");
  if (error) throw new Error(error.message);
  if (!deleted?.length) throw new Error("取り消せる確定済みの精算書がありません(精算完了後は取り消せません)");
  await audit(user.userId, "zagumi.settlement_unconfirmed", "tk_zagumi_settlements", deleted[0].id, { memberId });
  revalidateZagumi(eventId);
}

// 精算完了(支払い・徴収が済んだ)。
// 精算書に含めた経費申請を「精算済み」に、相殺したキャスト代払いの注文を「支払済み」にする。
export async function markSettlementPaid(eventId: string, memberId: string, formData: FormData) {
  const user = await requireRole("admin");
  const data = await loadZagumi(eventId);
  const view = data?.members.find((m) => m.member.id === memberId);
  if (!view?.settlement) throw new Error("確定済みの精算書がありません");
  if (view.settlement.status !== "confirmed") throw new Error("既に精算完了しています");
  if (view.outdated) {
    throw new Error("確定後に精算内容が変わっています。内容を確認して再確定してから精算完了にしてください");
  }
  const s = view.settlement;
  const admin = supabaseAdmin();
  const now = new Date().toISOString();

  // 状態遷移は confirmed の行に限定(二重完了の防止)
  const { data: updated, error } = await admin
    .from("tk_zagumi_settlements")
    .update({ status: "paid", paid_by: user.userId, paid_at: now, payment_note: str(formData, "payment_note") })
    .eq("id", s.id)
    .eq("status", "confirmed")
    .select("id");
  if (error) throw new Error(error.message);
  if (!updated?.length) throw new Error("他の操作で状態が変わりました。再読み込みしてください");

  if (s.claim_ids.length) {
    const { error: cErr } = await admin
      .from("tk_expense_claims")
      .update({ status: "reimbursed", reimbursed_by: user.userId, reimbursed_at: now, updated_at: now })
      .in("id", s.claim_ids)
      .eq("status", "approved");
    if (cErr) throw new Error(cErr.message);
  }

  if (s.order_ids.length) {
    const { data: orders } = await admin
      .from("tk_orders")
      .select("id, total")
      .in("id", s.order_ids)
      .eq("status", "active")
      .eq("payment_status", "pending");
    for (const o of orders ?? []) {
      await admin.from("tk_payments").insert({
        org_id: ORG_ID,
        order_id: o.id,
        provider: "cash",
        amount: o.total,
        status: "succeeded",
        received_by: user.userId,
        received_at: now,
      });
      await admin.from("tk_orders").update({ payment_status: "paid" }).eq("id", o.id).eq("payment_status", "pending");
      await audit(user.userId, "payment.settled_in_zagumi", "tk_orders", o.id, { amount: o.total, settlementId: s.id });
    }
  }

  await audit(user.userId, "zagumi.settlement_paid", "tk_zagumi_settlements", s.id, {
    net: s.net_amount,
    claims: s.claim_ids.length,
    orders: s.order_ids.length,
  });
  revalidateZagumi(eventId);
  revalidatePath(`/admin/e/${eventId}`);
  revalidatePath("/cast");
}
