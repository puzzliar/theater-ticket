import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { calcGuarantee, type SoldUnit } from "@/lib/guarantee";
import { loadMerchBackByCast } from "@/lib/merch-server";
import {
  computeSettlement,
  type LineKind,
  type SettlementInput,
  type SettlementLine,
  type SettlementStatus,
  type SettlementTotals,
} from "@/lib/zagumi";

export interface ZagumiMember {
  id: string;
  event_id: string;
  cast_id: string | null;
  user_id: string | null;
  name: string;
  role_label: string;
  base_fee: number;
  withholding: boolean;
  note: string;
  sort_order: number;
}

export interface ZagumiAdjustment {
  id: string;
  member_id: string;
  kind: LineKind;
  label: string;
  amount: number;
  note: string;
  created_at: string;
}

export interface ZagumiSettlementRow {
  id: string;
  event_id: string;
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
  member: ZagumiMember;
  accountUserId: string | null; // 立替経費・本人閲覧の紐づけ先
  isCast: boolean;
  input: SettlementInput;
  draft: { lines: SettlementLine[]; totals: SettlementTotals };
  adjustments: ZagumiAdjustment[];
  settlement: ZagumiSettlementRow | null;
  status: SettlementStatus;
  // 確定済みの精算書と現在の計算が食い違う(確定後にデータが変わった)
  outdated: boolean;
  warnings: string[];
}

export interface ZagumiData {
  event: { id: string; name: string; venue_name: string };
  members: MemberView[];
  unsyncedCasts: { id: string; name: string }[];
  unregisteredClaimants: { userId: string; name: string; amount: number; count: number }[];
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

// 主催と現金精算(立替)を選んだキャスト代払い: 座組精算で相殺する対象
export function isOrganizerSettledCastPaid(o: Pick<OrderWithItems, "payment_method" | "settlement_method" | "payment_status" | "status">) {
  return (
    o.status === "active" &&
    o.payment_status === "pending" &&
    o.payment_method === "cast_paid" &&
    o.settlement_method === "cash_with_organizer"
  );
}

export async function loadZagumi(eventId: string): Promise<ZagumiData | null> {
  const admin = supabaseAdmin();
  const { data: event } = await admin.from("tk_events").select("id, name, venue_name").eq("id", eventId).maybeSingle();
  if (!event) return null;

  const [
    { data: stages },
    { data: casts },
    { data: members },
    { data: adjustments },
    { data: settlements },
    { data: claims },
    merchBackByCast,
  ] = await Promise.all([
      admin.from("tk_stages").select("id, name, starts_at").eq("event_id", eventId),
      admin.from("tk_casts").select("id, name, user_id").eq("event_id", eventId).order("name"),
      admin.from("tk_zagumi_members").select("*").eq("event_id", eventId).order("sort_order").order("created_at"),
      admin.from("tk_zagumi_adjustments").select("*").eq("event_id", eventId).order("created_at"),
      admin.from("tk_zagumi_settlements").select("*").eq("event_id", eventId),
      admin
        .from("tk_expense_claims")
        .select("id, claimant_user_id, claimant_name, description, category, amount, spent_on, status")
        .eq("event_id", eventId)
        .in("status", ["pending", "approved"]),
      loadMerchBackByCast(eventId),
    ]);

  const stageList = stages ?? [];
  const stageName = new Map(stageList.map((s) => [s.id, s.name as string]));
  const stageIds = stageList.map((s) => s.id);
  const { data: orders } = stageIds.length
    ? await admin
        .from("tk_orders")
        .select(
          "id, stage_id, cast_id, buyer_name, total, status, payment_status, payment_method, settlement_method, tk_order_items(qty, unit_price, guarantee_snapshot)",
        )
        .in("stage_id", stageIds)
        .eq("status", "active")
        .not("cast_id", "is", null)
    : { data: [] };
  const orderList = (orders ?? []) as OrderWithItems[];

  const castList = casts ?? [];
  const castById = new Map(castList.map((c) => [c.id, c]));
  const memberList = (members ?? []) as ZagumiMember[];
  const claimList = claims ?? [];
  const adjList = (adjustments ?? []) as ZagumiAdjustment[];
  const settlementByMember = new Map(
    ((settlements ?? []) as ZagumiSettlementRow[]).map((s) => [s.member_id, s]),
  );

  const memberViews: MemberView[] = memberList.map((m) => {
    const cast = m.cast_id ? castById.get(m.cast_id) : undefined;
    const accountUserId = m.user_id ?? cast?.user_id ?? null;
    const warnings: string[] = [];

    let ticketBack: SettlementInput["ticketBack"] = null;
    let merchBack: SettlementInput["merchBack"] = null;
    let castPaidOrders: SettlementInput["castPaidOrders"] = [];
    if (m.cast_id) {
      const mine = orderList.filter((o) => o.cast_id === m.cast_id);
      const organizerSettled = mine.filter(isOrganizerSettledCastPaid);
      // ギャラ対象: 支払済み + 本精算で相殺するキャスト代払い(相殺=支払として扱う)
      const counted = [...mine.filter((o) => o.payment_status === "paid"), ...organizerSettled];
      const units: SoldUnit[] = counted.flatMap((o) =>
        (o.tk_order_items ?? []).flatMap((i) =>
          Array.from({ length: i.qty }, () => ({ unitPrice: i.unit_price, snapshot: i.guarantee_snapshot })),
        ),
      );
      ticketBack = {
        amount: calcGuarantee(units),
        count: units.length,
        sales: counted.reduce((s, o) => s + o.total, 0),
      };
      merchBack = merchBackByCast.get(m.cast_id) ?? null;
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
      if (!cast?.user_id) warnings.push("キャストにアカウントが未紐づけのため、立替経費の自動取り込みと本人の精算書閲覧ができません");
    }

    const myClaims = accountUserId ? claimList.filter((c) => c.claimant_user_id === accountUserId) : [];
    const pendingClaims = myClaims.filter((c) => c.status === "pending");
    if (pendingClaims.length) {
      warnings.push(`承認待ちの経費申請が${pendingClaims.length}件あります。承認すると精算に含まれます`);
    }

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
      accountUserId,
      isCast: !!m.cast_id,
      input,
      draft,
      adjustments: adjList.filter((a) => a.member_id === m.id),
      settlement,
      status: settlement?.status ?? "draft",
      outdated,
      warnings,
    };
  });

  const memberCastIds = new Set(memberList.map((m) => m.cast_id).filter(Boolean));
  const unsyncedCasts = castList.filter((c) => !memberCastIds.has(c.id)).map((c) => ({ id: c.id, name: c.name }));

  const knownUsers = new Set(memberViews.map((v) => v.accountUserId).filter(Boolean));
  const unregistered = new Map<string, { userId: string; name: string; amount: number; count: number }>();
  for (const c of claimList) {
    if (knownUsers.has(c.claimant_user_id)) continue;
    // 未登録のキャスト(座組未取り込み)の立替は「キャストを取り込む」で解消するため除外
    if (castList.some((cast) => cast.user_id === c.claimant_user_id)) continue;
    const u = unregistered.get(c.claimant_user_id) ?? { userId: c.claimant_user_id, name: c.claimant_name, amount: 0, count: 0 };
    u.amount += c.amount;
    u.count += 1;
    unregistered.set(c.claimant_user_id, u);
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

  const now = Date.now();
  return {
    event,
    members: memberViews,
    unsyncedCasts,
    unregisteredClaimants: [...unregistered.values()],
    upcomingStages: stageList.filter((s) => new Date(s.starts_at).getTime() > now).length,
    totals,
  };
}

export type SettlementWithEvent = ZagumiSettlementRow & {
  tk_events: { name: string; venue_name: string } | null;
  tk_zagumi_members: { user_id: string | null; note: string; tk_casts: { user_id: string | null } | null } | null;
};

function ownerUserId(s: SettlementWithEvent): string | null {
  const m = s.tk_zagumi_members;
  return m?.user_id ?? m?.tk_casts?.user_id ?? null;
}

const SETTLEMENT_SELECT = "*, tk_events(name, venue_name), tk_zagumi_members(user_id, note, tk_casts(user_id))";

// 本人の確定済み精算書(キャストは tk_casts.user_id、スタッフは座組メンバーの user_id で判定)
export async function loadMySettlements(userId: string): Promise<SettlementWithEvent[]> {
  const admin = supabaseAdmin();
  const [{ data: casts }, { data: staffMembers }] = await Promise.all([
    admin.from("tk_casts").select("id").eq("user_id", userId),
    admin.from("tk_zagumi_members").select("id").eq("user_id", userId),
  ]);
  const castIds = (casts ?? []).map((c) => c.id);
  const { data: castMembers } = castIds.length
    ? await admin.from("tk_zagumi_members").select("id").in("cast_id", castIds)
    : { data: [] };
  const memberIds = [...(staffMembers ?? []), ...(castMembers ?? [])].map((m) => m.id);
  if (memberIds.length === 0) return [];
  const { data } = await admin
    .from("tk_zagumi_settlements")
    .select(SETTLEMENT_SELECT)
    .in("member_id", memberIds)
    .order("confirmed_at", { ascending: false });
  return ((data ?? []) as SettlementWithEvent[]).filter((s) => ownerUserId(s) === userId);
}

// 精算書1件。主催は全件、それ以外は本人の精算書のみ(他メンバーの精算書は存在も明かさない)
export async function loadSettlementFor(
  settlementId: string,
  user: { userId: string; role: string },
): Promise<SettlementWithEvent | null> {
  const { data } = await supabaseAdmin()
    .from("tk_zagumi_settlements")
    .select(SETTLEMENT_SELECT)
    .eq("id", settlementId)
    .maybeSingle();
  if (!data) return null;
  const s = data as SettlementWithEvent;
  if (user.role === "admin" || ownerUserId(s) === user.userId) return s;
  return null;
}
