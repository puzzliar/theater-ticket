import "server-only";
import { notFound, redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getSessionUser, type SessionUser } from "@/lib/core/session";
import { isAdminRole, type OrganizationRow, type OrgRole } from "@/lib/core/types";

// ZAGUMI精算の権限。座組(core_ 組織)と公演(rh_productions)は ZAGUMIスケジュール/シフトと共通。
//   主催 = 公演の組織の owner/admin。予算・経費の承認・座組精算を操作できる
//   メンバー = 公演の参加者(rh_production_members)。自分の経費申請と、確定した自分の精算書を見られる
// 主催者/出演者モードは表示の切り替えなので、ここでは権限そのもので判定する。

export interface PayProduction {
  id: string;
  org_id: string;
  name: string;
  status: "planning" | "rehearsing" | "running" | "closed";
  management_mode: "ensemble" | "shift";
  opens_on: string | null;
  closes_on: string | null;
  tk_event_id: string | null;
  org: Pick<OrganizationRow, "id" | "name" | "slug" | "kind">;
}

const PRODUCTION_SELECT =
  "id, org_id, name, status, management_mode, opens_on, closes_on, tk_event_id, core_organizations!inner(id, name, slug, kind, status)";

type ProductionRow = Omit<PayProduction, "org"> & {
  core_organizations: PayProduction["org"] & { status: string };
};

function toProduction(r: ProductionRow): PayProduction {
  const { core_organizations: org, ...rest } = r;
  return { ...rest, org: { id: org.id, name: org.name, slug: org.slug, kind: org.kind } };
}

function sortProductions(list: PayProduction[]): PayProduction[] {
  // 終演していない公演を先に、その中は初日の新しい順
  return list.sort(
    (a, b) =>
      Number(a.status === "closed") - Number(b.status === "closed") ||
      (b.opens_on ?? "").localeCompare(a.opens_on ?? "") ||
      a.name.localeCompare(b.name, "ja"),
  );
}

// 画面用: 未ログインならログインへ
export async function requirePayUser(next: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

// Server Action / Route Handler 用: 例外で止める
export async function getPayUserOrThrow(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new Error("ログインが必要です");
  return user;
}

async function adminOrgIds(profileId: string): Promise<string[]> {
  const { data } = await supabaseAdmin()
    .from("core_org_members")
    .select("org_id, role")
    .eq("profile_id", profileId)
    .eq("status", "active");
  return (data ?? []).filter((m) => isAdminRole(m.role as OrgRole)).map((m) => m.org_id as string);
}

// 自分が主催(組織の owner/admin)として扱える公演
export async function listAdminProductions(profileId: string): Promise<PayProduction[]> {
  const orgIds = await adminOrgIds(profileId);
  if (orgIds.length === 0) return [];
  const { data } = await supabaseAdmin()
    .from("rh_productions")
    .select(PRODUCTION_SELECT)
    .in("org_id", orgIds)
    .eq("core_organizations.status", "active");
  return sortProductions(((data ?? []) as unknown as ProductionRow[]).map(toProduction));
}

// 自分が参加者として入っている公演
export async function listMemberProductions(profileId: string): Promise<PayProduction[]> {
  const admin = supabaseAdmin();
  const { data: rows } = await admin
    .from("rh_production_members")
    .select("production_id, rh_participants!inner(profile_id, is_active)")
    .eq("rh_participants.profile_id", profileId)
    .eq("rh_participants.is_active", true);
  const ids = [...new Set((rows ?? []).map((r) => r.production_id as string))];
  if (ids.length === 0) return [];
  const { data } = await admin
    .from("rh_productions")
    .select(PRODUCTION_SELECT)
    .in("id", ids)
    .eq("core_organizations.status", "active");
  return sortProductions(((data ?? []) as unknown as ProductionRow[]).map(toProduction));
}

// 経費を申請できる公演(主催する公演 + 参加している公演)
export async function listClaimableProductions(profileId: string): Promise<PayProduction[]> {
  const [adminList, memberList] = await Promise.all([listAdminProductions(profileId), listMemberProductions(profileId)]);
  const map = new Map<string, PayProduction>();
  for (const p of [...adminList, ...memberList]) map.set(p.id, p);
  return sortProductions([...map.values()]);
}

export async function loadProduction(productionId: string): Promise<PayProduction | null> {
  if (!/^[0-9a-f-]{36}$/i.test(productionId)) return null;
  const { data } = await supabaseAdmin()
    .from("rh_productions")
    .select(PRODUCTION_SELECT)
    .eq("id", productionId)
    .eq("core_organizations.status", "active")
    .maybeSingle();
  return data ? toProduction(data as unknown as ProductionRow) : null;
}

export async function isOrgAdmin(profileId: string, orgId: string): Promise<boolean> {
  const { data } = await supabaseAdmin()
    .from("core_org_members")
    .select("role")
    .eq("org_id", orgId)
    .eq("profile_id", profileId)
    .eq("status", "active")
    .maybeSingle();
  return isAdminRole(data?.role as OrgRole | undefined);
}

export async function isProductionMember(profileId: string, productionId: string): Promise<boolean> {
  const { data } = await supabaseAdmin()
    .from("rh_production_members")
    .select("production_id, rh_participants!inner(profile_id, is_active)")
    .eq("production_id", productionId)
    .eq("rh_participants.profile_id", profileId)
    .eq("rh_participants.is_active", true)
    .limit(1);
  return (data ?? []).length > 0;
}

// 主催用の画面: 権限がなければ存在も明かさない
export async function requireProductionAdmin(productionId: string, next: string): Promise<{ user: SessionUser; production: PayProduction }> {
  const user = await requirePayUser(next);
  const production = await loadProduction(productionId);
  if (!production || !(await isOrgAdmin(user.id, production.org_id))) notFound();
  return { user, production };
}

// 主催用の Server Action / Route Handler
export async function assertProductionAdmin(productionId: string): Promise<{ user: SessionUser; production: PayProduction }> {
  const user = await getPayUserOrThrow();
  const production = await loadProduction(productionId);
  if (!production || !(await isOrgAdmin(user.id, production.org_id))) throw new Error("この公演を管理する権限がありません");
  return { user, production };
}
