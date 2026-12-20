import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { calcGuarantee, type SoldUnit } from "@/lib/guarantee";
import { loadMerchBackByCast } from "@/lib/merch-server";
import type { MerchBackSummary } from "@/lib/merch";
import {
  computeSettlement,
  type LineKind,
  type SettlementInput,
  type SettlementLine,
  type SettlementStatus,
  type SettlementTotals,
} from "@/lib/pay/settlement";
import { isOrgAdmin, type PayProduction } from "@/lib/pay/access";

// 座組精算の集計。メンバーは公演の参加者(rh_participants)から取り込み、
// チケットバック・物販バックとキャスト代払いは、公演に紐づいた ZAGUMIチケットの公演のキャスト(tk_cast_id)から取る。

export interface PayMember {
  id: string;
  production_id: string;
  participant_id: string | null;
  profile_id: string | null;
  tk_cast_id: string | null;
  name: string;
  role_label: string;
  base_fee: number;
  withholding: boolean;
  note: string;
  sort_order: number;
}

export interface PayAdjustment {
  id: string;
  member_id: string;
  kind: LineKind;
  label: string;
  amount: number;
  note: string;
  created_at: string;
}

export interface PaySettlementRow {
  id: string;
  org_id: string;
  production_id: string;
  member_id: string;
  status: "confirmed" | "paid";
  calc_version: number;
  member_name: string;
  role_label: string;
  lines: SettlementLine[];
  gross_fee: number;
  withholding_tax: number;
  reimbursement: number;
  deduction: number;
  net_amount: number;
  claim_ids: string[];
  order_ids: string[];
  confirmed_at: string;
  paid_at: string | null;
  payment_note: string;
}

export interface MemberView {
  member: PayMember;
  accountProfileId: string | null; // 立替経費・本人閲覧の紐づけ先(参加者の本人アカウント、なければ手動の紐づけ)
  isParticipant: boolean;
  tkCastName: string | null;
  input: SettlementInput;
  draft: { lines: SettlementLine[]; totals: SettlementTotals };
  adjustments: PayAdjustment[];
  settlement: PaySettlementRow | null;
  status: SettlementStatus;
  // 確定済みの精算書と現在の計算が食い違う(確定後にデータが変わった)
  outdated: boolean;
  warnings: string[];
}

export interface SettlementBoard {
  members: MemberView[];
  // 公演の参加者のうち、まだ精算メンバーにいない人
  unsyncedParticipants: { id: string; name: string }[];
  // 紐づいたチケットの公演のキャストのうち、どのメンバーにも割り当てられていない人(チケットバックが漏れる)
  unmappedCasts: { id: string; name: string }[];
  // 経費申請者のうち、メンバーにいない人
  unregisteredClaimants: { profileId: string; name: string; amount: number; count: number }[];
  ticketCasts: { id: string; name: string }[];
  orgPeople: { profileId: string; name: string }[];
  upcomingStages: number;
  totals: {
    payout: number; // 支払総額(+の差引合計)
    collect: number; // 徴収総額(−の差引合計の絶対値)
    withholdingTax: number; // 源泉徴収税額合計(納付額)
    grossFee: number;
  };
}

type OrderWithItems = {
  id: string;
  stage_id: string;
  cast_id: string | null;
  buyer_name: string;
  total: number;
  status: string;
  payment_status: string;
  payment_method: string;
  settlement_method: string | null;
  tk_order_items: { qty: number; unit_price: number; guarantee_snapshot: SoldUnit["snapshot"] }[];
};

// 「キャスト代払い」で「主催と現金精算(立替)」を選んだ未決済の注文: 座組精算で相殺する対象
export function isOrganizerSettledCastPaid(o: Pick<OrderWithItems, "payment_method" | "settlement_method" | "payment_status" | "status">) {
  return (
    o.status === "active" &&
    o.payment_status === "pending" &&
    o.payment_method === "cast_paid" &&
    o.settlement_method === "cash_with_organizer"
  );
}

export async function loadSettlementBoard(production: PayProduction): Promise<SettlementBoard> {
  const admin = supabaseAdmin();
  const productionId = production.id;
  const tkEventId = production.tk_event_id;

  const [
    { data: members },
    { data: adjustments },
    { data: settlements },
    { data: claims },
    { data: prodMembers },
    { data: orgMembers },
  ] = await Promise.all([
    admin
      .from("py_members")
      .select("*, rh_participants(profile_id, display_name)")
      .eq("production_id", productionId)
      .order("sort_order")
      .order("created_at"),
    admin.from("py_adjustments").select("*").eq("production_id", productionId).order("created_at"),
    admin.from("py_settlements").select("*").eq("production_id", productionId),
    admin
      .from("py_expense_claims")
      .select("id, claimant_profile_id, claimant_name, description, category, amount, spent_on, status")
      .eq("production_id", productionId)
      .in("status", ["pending", "approved"]),
    admin
      .from("rh_production_members")
      .select("participant_id, rh_participants!inner(id, display_name, is_active)")
      .eq("production_id", productionId)
      .eq("rh_participants.is_active", true),
    admin
      .from("core_org_members")
      .select("profile_id, core_profiles!inner(display_name)")
      .eq("org_id", production.org_id)
      .eq("status", "active"),
  ]);

  // ZAGUMIチケットの公演(紐づいているときだけ)
  let stageList: { id: string; name: string; starts_at: string }[] = [];
  let castList: { id: string; name: string; user_id: string | null }[] = [];
  let orderList: OrderWithItems[] = [];
  let merchBackByCast = new Map<string, MerchBackSummary>();
  if (tkEventId) {
    const [{ data: stages }, { data: casts }, merchBack] = await Promise.all([
      admin.from("tk_stages").select("id, name, starts_at").eq("event_id", tkEventId),
      admin.from("tk_casts").select("id, name, user_id").eq("event_id", tkEventId).order("name"),
      loadMerchBackByCast(tkEventId),
    ]);
    merchBackByCast = merchBack;
    stageList = stages ?? [];
    castList = casts ?? [];
    const stageIds = stageList.map((s) => s.id);
    if (stageIds.length) {
      const { data: orders } = await admin
        .from("tk_orders")
        .select(
          "id, stage_id, cast_id, buyer_name, total, status, payment_status, payment_method, settlement_method, tk_order_items(qty, unit_price, guarantee_snapshot)",
        )
        .in("stage_id", stageIds)
        .eq("status", "active")
        .not("cast_id", "is", null);
      orderList = (orders ?? []) as OrderWithItems[];
    }
  }
  const stageName = new Map(stageList.map((s) => [s.id, s.name]));
  const castById = new Map(castList.map((c) => [c.id, c]));

  const memberRows = (members ?? []) as (PayMember & { rh_participants: { profile_id: string | null; display_name: string } | null })[];
  const claimList = claims ?? [];
  const adjList = (adjustments ?? []) as PayAdjustment[];
  const settlementByMember = new Map(((settlements ?? []) as PaySettlementRow[]).map((s) => [s.member_id, s]));

  const memberViews: MemberView[] = memberRows.map(({ rh_participants: participant, ...m }) => {
    const accountProfileId = participant?.profile_id ?? m.profile_id ?? null;
    const warnings: string[] = [];

    let ticketBack: SettlementInput["ticketBack"] = null;
    let merchBack: SettlementInput["merchBack"] = null;
    let castPaidOrders: SettlementInput["castPaidOrders"] = [];
    const cast = m.tk_cast_id ? castById.get(m.tk_cast_id) : undefined;
    if (m.tk_cast_id && tkEventId) {
      const mine = orderList.filter((o) => o.cast_id === m.tk_cast_id);
      const organizerSettled = mine.filter(isOrganizerSettledCastPaid);
      // ギャラ対象: 支払済み + 本精算で相殺するキャスト代払い(相殺=支払として扱う)
      const counted = [...mine.filter((o) => o.payment_status === "paid"), ...organizerSettled];
      const units: SoldUnit[] = counted.flatMap((o) =>
        (o.tk_order_items ?? []).flatMap((i) =>
          Array.from({ length: i.qty }, () => ({ unitPrice: i.unit_price, snapshot: i.guarantee_snapshot })),
        ),
      );
      ticketBack = { amount: calcGuarantee(units), count: units.length, sales: counted.reduce((s, o) => s + o.total, 0) };
      merchBack = merchBackByCast.get(m.tk_cast_id) ?? null;
      castPaidOrders = organizerSettled.map((o) => ({
        id: o.id,
        buyer_name: o.buyer_name,
        stageName: stageName.get(o.stage_id) ?? "",
        total: o.total,
        qty: (o.tk_order_items ?? []).reduce((s, i) => s + i.qty, 0),
      }));
      const unpaid = mine.filter((o) => o.payment_status === "pending" && !isOrganizerSettledCastPaid(o));
      if (unpaid.length) {
        warnings.push(
          `未決済の扱い注文が${unpaid.length}件(¥${unpaid.reduce((s, o) => s + o.total, 0).toLocaleString("ja-JP")})あります。支払われるまでチケットバックに含まれません`,
        );
      }
    }
    if (!accountProfileId) {
      warnings.push("ZAGUMIアカウントに紐づいていないため、立替経費の自動取り込みと本人の精算書閲覧ができません");
    }

    const myClaims = accountProfileId ? claimList.filter((c) => c.claimant_profile_id === accountProfileId) : [];
    const pendingClaims = myClaims.filter((c) => c.status === "pending");
    if (pendingClaims.length) warnings.push(`承認待ちの経費申請が${pendingClaims.length}件あります。承認すると精算に含まれます`);

    const input: SettlementInput = {
      baseFee: m.base_fee,
      withholding: m.withholding,
      ticketBack,
      merchBack,
      claims: myClaims
        .filter((c) => c.status === "approved")
        .map((c) => ({ id: c.id, description: c.description, category: c.category, amount: c.amount, spent_on: c.spent_on })),
      castPaidOrders,
      adjustments: adjList.filter((a) => a.member_id === m.id),
    };
    const draft = computeSettlement(input);
    const settlement = settlementByMember.get(m.id) ?? null;
    const outdated =
      settlement?.status === "confirmed" &&
      (settlement.net_amount !== draft.totals.net ||
        settlement.gross_fee !== draft.totals.grossFee ||
        JSON.stringify(settlement.lines) !== JSON.stringify(draft.lines));

    return {
      member: m,
      accountProfileId,
      isParticipant: Boolean(m.participant_id),
      tkCastName: cast?.name ?? null,
      input,
      draft,
      adjustments: adjList.filter((a) => a.member_id === m.id),
      settlement,
      status: settlement?.status ?? "draft",
      outdated,
      warnings,
    };
  });

  const memberParticipantIds = new Set(memberRows.map((m) => m.participant_id).filter(Boolean));
  const unsyncedParticipants = ((prodMembers ?? []) as unknown as { participant_id: string; rh_participants: { id: string; display_name: string } }[])
    .filter((pm) => !memberParticipantIds.has(pm.participant_id))
    .map((pm) => ({ id: pm.participant_id, name: pm.rh_participants.display_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "ja"));

  const mappedCastIds = new Set(memberRows.map((m) => m.tk_cast_id).filter(Boolean));
  const unmappedCasts = castList.filter((c) => !mappedCastIds.has(c.id)).map((c) => ({ id: c.id, name: c.name }));

  const knownProfiles = new Set(memberViews.map((v) => v.accountProfileId).filter(Boolean));
  const unregistered = new Map<string, { profileId: string; name: string; amount: number; count: number }>();
  for (const c of claimList) {
    if (knownProfiles.has(c.claimant_profile_id)) continue;
    const u = unregistered.get(c.claimant_profile_id) ?? { profileId: c.claimant_profile_id, name: c.claimant_name, amount: 0, count: 0 };
    u.amount += c.amount;
    u.count += 1;
    unregistered.set(c.claimant_profile_id, u);
  }

  // 精算書の値で集計(確定済みは確定値、未確定は計算値)
  const totals = { payout: 0, collect: 0, withholdingTax: 0, grossFee: 0 };
  for (const v of memberViews) {
    const net = v.settlement ? v.settlement.net_amount : v.draft.totals.net;
    if (net > 0) totals.payout += net;
    else totals.collect += -net;
    totals.withholdingTax += v.settlement ? v.settlement.withholding_tax : v.draft.totals.withholdingTax;
    totals.grossFee += v.settlement ? v.settlement.gross_fee : v.draft.totals.grossFee;
  }

  const orgPeople = ((orgMembers ?? []) as unknown as { profile_id: string; core_profiles: { display_name: string } }[])
    .map((o) => ({ profileId: o.profile_id, name: o.core_profiles.display_name || "(名前未設定)" }))
    .sort((a, b) => a.name.localeCompare(b.name, "ja"));

  const now = Date.now();
  return {
    members: memberViews,
    unsyncedParticipants,
    unmappedCasts,
    unregisteredClaimants: [...unregistered.values()],
    ticketCasts: castList.map((c) => ({ id: c.id, name: c.name })),
    orgPeople,
    upcomingStages: stageList.filter((s) => new Date(s.starts_at).getTime() > now).length,
    totals,
  };
}

export type SettlementWithProduction = PaySettlementRow & {
  rh_productions: { name: string; core_organizations: { name: string } | null } | null;
  py_members: { profile_id: string | null; note: string; rh_participants: { profile_id: string | null } | null } | null;
};

const SETTLEMENT_SELECT =
  "*, rh_productions(name, core_organizations(name)), py_members(profile_id, note, rh_participants(profile_id))";

function ownerProfileId(s: SettlementWithProduction): string | null {
  const m = s.py_members;
  return m?.rh_participants?.profile_id ?? m?.profile_id ?? null;
}

// 本人の確定済み精算書
export async function loadMySettlements(profileId: string): Promise<SettlementWithProduction[]> {
  const admin = supabaseAdmin();
  const [{ data: participants }, { data: direct }] = await Promise.all([
    admin.from("rh_participants").select("id").eq("profile_id", profileId),
    admin.from("py_members").select("id").eq("profile_id", profileId),
  ]);
  const participantIds = (participants ?? []).map((p) => p.id);
  const { data: viaParticipant } = participantIds.length
    ? await admin.from("py_members").select("id").in("participant_id", participantIds)
    : { data: [] };
  const memberIds = [...new Set([...(direct ?? []), ...(viaParticipant ?? [])].map((m) => m.id))];
  if (memberIds.length === 0) return [];
  const { data } = await admin
    .from("py_settlements")
    .select(SETTLEMENT_SELECT)
    .in("member_id", memberIds)
    .order("confirmed_at", { ascending: false });
  return ((data ?? []) as SettlementWithProduction[]).filter((s) => ownerProfileId(s) === profileId);
}

// 精算書 1 件。主催は全件、それ以外は本人の精算書のみ(他メンバーの精算書は存在も明かさない)
export async function loadSettlementFor(
  settlementId: string,
  profileId: string,
): Promise<{ settlement: SettlementWithProduction; isAdmin: boolean } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(settlementId)) return null;
  const { data } = await supabaseAdmin().from("py_settlements").select(SETTLEMENT_SELECT).eq("id", settlementId).maybeSingle();
  if (!data) return null;
  const s = data as SettlementWithProduction;
  if (await isOrgAdmin(profileId, s.org_id)) return { settlement: s, isAdmin: true };
  if (ownerProfileId(s) === profileId) return { settlement: s, isAdmin: false };
  return null;
}
