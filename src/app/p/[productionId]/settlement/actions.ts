"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { audit } from "@/lib/core/session";
import { assertProductionAdmin } from "@/lib/pay/access";
import { loadSettlementBoard } from "@/lib/pay/settlement-server";
import { SETTLEMENT_CALC_VERSION, type LineKind } from "@/lib/pay/settlement";

// 座組精算の主催操作: メンバー・調整明細の編集と、精算書の確定・取り消し・精算完了

const PART_ROLE_LABEL: Record<string, string> = { cast: "出演", staff: "スタッフ", director: "演出", organizer: "制作" };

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

function revalidateSettlement(productionId: string) {
  revalidatePath(`/p/${productionId}/settlement`);
  revalidatePath(`/p/${productionId}/expenses`);
  revalidatePath(`/p/${productionId}`);
  revalidatePath("/settlements");
  revalidatePath("/expenses");
  revalidatePath("/home");
}

async function loadMember(productionId: string, memberId: string) {
  const admin = supabaseAdmin();
  const { data: member } = await admin
    .from("py_members")
    .select("*")
    .eq("id", memberId)
    .eq("production_id", productionId)
    .maybeSingle();
  if (!member) throw new Error("座組メンバーが見つかりません");
  const { data: settlement } = await admin.from("py_settlements").select("id, status").eq("member_id", memberId).maybeSingle();
  return { member, settlement };
}

// 精算完了後は明細を変えられない(精算書と実際の支払いを一致させるため)
async function assertEditable(productionId: string, memberId: string) {
  const { member, settlement } = await loadMember(productionId, memberId);
  if (settlement?.status === "paid") throw new Error("精算完了済みのメンバーは変更できません");
  return member;
}

async function nextSortOrder(productionId: string): Promise<number> {
  const { count } = await supabaseAdmin()
    .from("py_members")
    .select("id", { count: "exact", head: true })
    .eq("production_id", productionId);
  return (count ?? 0) + 1;
}

// 公演の組織のメンバーであるアカウントだけ紐づけられる
async function validProfileId(orgId: string, profileId: string | null): Promise<string | null> {
  if (!profileId) return null;
  const { data } = await supabaseAdmin()
    .from("core_org_members")
    .select("profile_id")
    .eq("org_id", orgId)
    .eq("profile_id", profileId)
    .eq("status", "active")
    .maybeSingle();
  if (!data) throw new Error("紐づけるアカウントが座組(組織)のメンバーではありません");
  return profileId;
}

// 紐づいたチケットの公演のキャストだけ割り当てられる
async function validCastId(tkEventId: string | null, castId: string | null): Promise<string | null> {
  if (!castId) return null;
  if (!tkEventId) throw new Error("ZAGUMIチケットの公演が紐づいていません");
  const { data } = await supabaseAdmin().from("tk_casts").select("id").eq("id", castId).eq("event_id", tkEventId).maybeSingle();
  if (!data) throw new Error("キャストが見つかりません");
  return castId;
}

function uniqueError(error: { code?: string; message: string }): never {
  if (error.code === "23505") throw new Error("同じ参加者・アカウント・キャストは1人のメンバーにしか紐づけられません");
  throw new Error(error.message);
}

// ========== メンバー ==========

// 公演の参加者のうち未登録の人を一括で取り込む。チケットのキャストはアカウントが同じなら自動で割り当てる
export async function syncMembers(productionId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  const board = await loadSettlementBoard(production);
  if (board.unsyncedParticipants.length === 0) return;
  const admin = supabaseAdmin();

  const ids = board.unsyncedParticipants.map((p) => p.id);
  const [{ data: participants }, { data: roles }] = await Promise.all([
    admin.from("rh_participants").select("id, profile_id, display_name, part").in("id", ids),
    admin.from("rh_production_members").select("participant_id, role_name").eq("production_id", productionId).in("participant_id", ids),
  ]);
  const roleName = new Map((roles ?? []).map((r) => [r.participant_id, r.role_name as string]));

  const castByProfile = new Map<string, string>();
  if (production.tk_event_id) {
    const { data: casts } = await admin.from("tk_casts").select("id, user_id").eq("event_id", production.tk_event_id);
    const mapped = new Set(board.members.map((m) => m.member.tk_cast_id).filter(Boolean));
    for (const c of casts ?? []) if (c.user_id && !mapped.has(c.id)) castByProfile.set(c.user_id, c.id);
  }

  const base = await nextSortOrder(productionId);
  const rows = (participants ?? [])
    .sort((a, b) => a.display_name.localeCompare(b.display_name, "ja"))
    .map((p, i) => ({
      org_id: production.org_id,
      production_id: productionId,
      participant_id: p.id,
      tk_cast_id: (p.profile_id && castByProfile.get(p.profile_id)) || null,
      name: p.display_name,
      role_label: roleName.get(p.id) || PART_ROLE_LABEL[p.part] || "",
      sort_order: base + i,
    }));
  // 一括で入れ、同時操作で一意制約に当たったら 1 件ずつ入れ直す(既にいる人は飛ばす)
  const { error } = await admin.from("py_members").insert(rows);
  if (error) {
    if (error.code !== "23505") throw new Error(error.message);
    for (const r of rows) {
      const { error: e } = await admin.from("py_members").insert(r);
      if (e && e.code !== "23505") throw new Error(e.message);
    }
  }
  await audit("pay.members_synced", { orgId: production.org_id, actorProfileId: user.id, target: productionId, detail: { count: rows.length } });
  revalidateSettlement(productionId);
}

// 参加者でない人(外部スタッフなど)を追加
export async function addMember(productionId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  const name = str(formData, "name");
  if (!name) throw new Error("名前を入力してください");
  const { data, error } = await supabaseAdmin()
    .from("py_members")
    .insert({
      org_id: production.org_id,
      production_id: productionId,
      profile_id: await validProfileId(production.org_id, str(formData, "profile_id") || null),
      tk_cast_id: await validCastId(production.tk_event_id, str(formData, "tk_cast_id") || null),
      name,
      role_label: str(formData, "role_label"),
      base_fee: yenInt(formData, "base_fee", "固定ギャラ"),
      withholding: formData.get("withholding") === "on",
      note: str(formData, "note"),
      sort_order: await nextSortOrder(productionId),
    })
    .select("id")
    .single();
  if (error) uniqueError(error);
  await audit("pay.member_added", { orgId: production.org_id, actorProfileId: user.id, target: data.id, detail: { productionId, name } });
  revalidateSettlement(productionId);
}

// 座組外の経費申請者をメンバーとして追加
export async function addClaimantAsMember(productionId: string, profileId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  const admin = supabaseAdmin();
  const { data: claim } = await admin
    .from("py_expense_claims")
    .select("claimant_name")
    .eq("production_id", productionId)
    .eq("claimant_profile_id", profileId)
    .limit(1)
    .maybeSingle();
  if (!claim) throw new Error("この公演への経費申請が見つかりません");
  const { data, error } = await admin
    .from("py_members")
    .insert({
      org_id: production.org_id,
      production_id: productionId,
      profile_id: profileId,
      name: claim.claimant_name || "(名前未設定)",
      role_label: "スタッフ",
      sort_order: await nextSortOrder(productionId),
    })
    .select("id")
    .single();
  if (error && error.code !== "23505") throw new Error(error.message);
  if (data) {
    await audit("pay.member_added", { orgId: production.org_id, actorProfileId: user.id, target: data.id, detail: { productionId, from: "claimant" } });
  }
  revalidateSettlement(productionId);
}

export async function updateMember(productionId: string, memberId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  const member = await assertEditable(productionId, memberId);
  const patch: Record<string, unknown> = {
    role_label: str(formData, "role_label"),
    base_fee: yenInt(formData, "base_fee", "固定ギャラ"),
    withholding: formData.get("withholding") === "on",
    note: str(formData, "note"),
    updated_at: new Date().toISOString(),
  };
  // チケットのキャストの割り当ては、選択肢を出したとき(チケットの公演が紐づいているとき)だけ変える
  if (formData.has("tk_cast_id")) {
    patch.tk_cast_id = await validCastId(production.tk_event_id, str(formData, "tk_cast_id") || null);
  }
  // 参加者から取り込んだ人の名前・アカウントは参加者情報に従う。それ以外のみ編集可
  if (!member.participant_id) {
    const name = str(formData, "name");
    if (!name) throw new Error("名前を入力してください");
    patch.name = name;
    patch.profile_id = await validProfileId(production.org_id, str(formData, "profile_id") || null);
  }
  const { error } = await supabaseAdmin().from("py_members").update(patch).eq("id", memberId);
  if (error) uniqueError(error);
  await audit("pay.member_updated", {
    orgId: production.org_id,
    actorProfileId: user.id,
    target: memberId,
    detail: { base_fee: patch.base_fee, withholding: patch.withholding, tk_cast_id: patch.tk_cast_id },
  });
  revalidateSettlement(productionId);
}

export async function deleteMember(productionId: string, memberId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  const { member, settlement } = await loadMember(productionId, memberId);
  if (settlement) throw new Error("精算書を確定済みのメンバーは外せません。先に確定を取り消してください");
  const { error } = await supabaseAdmin().from("py_members").delete().eq("id", memberId);
  if (error) throw new Error(error.message);
  await audit("pay.member_deleted", { orgId: production.org_id, actorProfileId: user.id, target: memberId, detail: { name: member.name } });
  revalidateSettlement(productionId);
}

// ========== 調整明細 ==========

export async function addAdjustment(productionId: string, memberId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  await assertEditable(productionId, memberId);
  const kind = str(formData, "kind") as LineKind;
  if (!["fee", "reimbursement", "deduction"].includes(kind)) throw new Error("区分が不正です");
  const label = str(formData, "label");
  if (!label) throw new Error("項目名を入力してください");
  const amount = yenInt(formData, "amount", "金額");
  if (amount <= 0) throw new Error("金額を入力してください");
  const { data, error } = await supabaseAdmin()
    .from("py_adjustments")
    .insert({
      org_id: production.org_id,
      production_id: productionId,
      member_id: memberId,
      kind,
      label,
      amount,
      note: str(formData, "note"),
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await audit("pay.adjustment_added", { orgId: production.org_id, actorProfileId: user.id, target: data.id, detail: { memberId, kind, label, amount } });
  revalidateSettlement(productionId);
}

export async function deleteAdjustment(productionId: string, memberId: string, adjustmentId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  await assertEditable(productionId, memberId);
  const { error } = await supabaseAdmin().from("py_adjustments").delete().eq("id", adjustmentId).eq("member_id", memberId);
  if (error) throw new Error(error.message);
  await audit("pay.adjustment_deleted", { orgId: production.org_id, actorProfileId: user.id, target: adjustmentId, detail: { memberId } });
  revalidateSettlement(productionId);
}

// ========== 精算書の確定・取り消し・完了 ==========

// 現在の計算結果を精算書として確定(スナップショット保存)。確定済み(未完了)なら最新の計算で再確定
export async function confirmSettlement(productionId: string, memberId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  const board = await loadSettlementBoard(production);
  const view = board.members.find((m) => m.member.id === memberId);
  if (!view) throw new Error("座組メンバーが見つかりません");
  if (view.settlement?.status === "paid") throw new Error("精算完了済みです");

  const { lines, totals } = view.draft;
  const row = {
    org_id: production.org_id,
    production_id: productionId,
    member_id: memberId,
    status: "confirmed" as const,
    calc_version: SETTLEMENT_CALC_VERSION,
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
    confirmed_by: user.id,
    confirmed_at: new Date().toISOString(),
  };

  const admin = supabaseAdmin();
  if (view.settlement) {
    const { data: updated, error } = await admin
      .from("py_settlements")
      .update(row)
      .eq("id", view.settlement.id)
      .eq("status", "confirmed")
      .select("id");
    if (error) throw new Error(error.message);
    if (!updated?.length) throw new Error("他の操作で状態が変わりました。再読み込みしてください");
    await audit("pay.settlement_reconfirmed", { orgId: production.org_id, actorProfileId: user.id, target: view.settlement.id, detail: { net: totals.net } });
  } else {
    const { data: inserted, error } = await admin.from("py_settlements").insert(row).select("id").single();
    if (error) {
      if (error.code === "23505") throw new Error("既に確定されています。再読み込みしてください");
      throw new Error(error.message);
    }
    await audit("pay.settlement_confirmed", { orgId: production.org_id, actorProfileId: user.id, target: inserted.id, detail: { net: totals.net } });
  }
  revalidateSettlement(productionId);
}

// 確定の取り消し(精算完了前のみ)
export async function unconfirmSettlement(productionId: string, memberId: string) {
  const { user, production } = await assertProductionAdmin(productionId);
  const { data: deleted, error } = await supabaseAdmin()
    .from("py_settlements")
    .delete()
    .eq("member_id", memberId)
    .eq("production_id", productionId)
    .eq("status", "confirmed")
    .select("id");
  if (error) throw new Error(error.message);
  if (!deleted?.length) throw new Error("取り消せる確定済みの精算書がありません(精算完了後は取り消せません)");
  await audit("pay.settlement_unconfirmed", { orgId: production.org_id, actorProfileId: user.id, target: deleted[0].id, detail: { memberId } });
  revalidateSettlement(productionId);
}

// 精算完了(支払い・徴収が済んだ)。
// 精算書に含めた経費申請を「精算済み」に、相殺したキャスト代払いの注文を ZAGUMIチケット側で「支払済み」にする。
export async function markSettlementPaid(productionId: string, memberId: string, formData: FormData) {
  const { user, production } = await assertProductionAdmin(productionId);
  const board = await loadSettlementBoard(production);
  const view = board.members.find((m) => m.member.id === memberId);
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
    .from("py_settlements")
    .update({ status: "paid", paid_by: user.id, paid_at: now, payment_note: str(formData, "payment_note") })
    .eq("id", s.id)
    .eq("status", "confirmed")
    .select("id");
  if (error) throw new Error(error.message);
  if (!updated?.length) throw new Error("他の操作で状態が変わりました。再読み込みしてください");

  if (s.claim_ids.length) {
    const { error: cErr } = await admin
      .from("py_expense_claims")
      .update({ status: "reimbursed", reimbursed_by: user.id, reimbursed_at: now, updated_at: now })
      .in("id", s.claim_ids)
      .eq("production_id", productionId)
      .eq("status", "approved");
    if (cErr) throw new Error(cErr.message);
  }

  if (s.order_ids.length && production.tk_event_id) {
    const { data: orders } = await admin
      .from("tk_orders")
      .select("id, org_id, total, tk_stages!inner(event_id)")
      .in("id", s.order_ids)
      .eq("tk_stages.event_id", production.tk_event_id)
      .eq("status", "active")
      .eq("payment_status", "pending");
    for (const o of orders ?? []) {
      // 支払済みへの遷移を先に取り、取れた注文だけ入金を記録する(二重計上の防止)
      const { data: flipped } = await admin
        .from("tk_orders")
        .update({ payment_status: "paid" })
        .eq("id", o.id)
        .eq("payment_status", "pending")
        .select("id");
      if (!flipped?.length) continue;
      await admin.from("tk_payments").insert({
        org_id: o.org_id,
        order_id: o.id,
        provider: "cash",
        amount: o.total,
        status: "succeeded",
        received_by: user.id,
        received_at: now,
      });
      await admin.from("tk_audit_logs").insert({
        org_id: o.org_id,
        actor_user_id: user.id,
        action: "payment.settled_in_pay",
        target_table: "tk_orders",
        target_id: o.id,
        detail: { amount: o.total, settlementId: s.id },
      });
    }
  }

  await audit("pay.settlement_paid", {
    orgId: production.org_id,
    actorProfileId: user.id,
    target: s.id,
    detail: { net: s.net_amount, claims: s.claim_ids.length, orders: s.order_ids.length },
  });
  revalidateSettlement(productionId);
}
