// 共通アカウント基盤 (core_) の型 (docs/account-platform.md)

export type OrgRole = "owner" | "admin" | "member";
export type Part = "cast" | "staff" | "director" | "organizer";
// 利用モード: 出演者(キャスト・スタッフとして予定を受け取る) / 主催者(座組と公演を管理する)
export type Mode = "cast" | "organizer";
export const MODE_LABEL: Record<Mode, string> = { cast: "出演者", organizer: "主催者" };

export type OrgKind = "troupe" | "producer" | "individual" | "other" | "personal";

export interface ProfileRow {
  id: string;
  display_name: string;
  email: string | null;
  default_part: Part;
  // 主な関わり方(複数可)。default_part はこのうち代表の 1 つ
  parts: Part[] | null;
  is_platform_admin: boolean;
  // テスト用アカウント(主催者コードなしで座組を作れる)
  is_tester: boolean | null;
  active_mode: Mode;
  onboarded_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationRow {
  id: string;
  slug: string;
  name: string;
  kind: OrgKind;
  region: string | null;
  status: "active" | "archived" | "suspended";
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrgMemberRow {
  org_id: string;
  profile_id: string;
  role: OrgRole;
  part: Part;
  status: "active" | "left" | "removed";
  joined_at: string;
}

export interface InvitationRow {
  id: string;
  org_id: string;
  token: string;
  role: "admin" | "member";
  part: Part | null;
  label: string;
  max_uses: number | null;
  used_count: number;
  expires_at: string;
  created_by: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface IdentityRow {
  profile_id: string;
  provider: "line" | "google_calendar";
  mode: Mode;
  provider_uid: string;
  email: string | null;
  display_name: string | null;
  secret_enc: string | null;
  meta: Record<string, unknown>;
  connected_at: string;
}

export interface OrganizerCodeRow {
  code: string;
  note: string;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
}

export const PART_LABEL: Record<Part, string> = {
  cast: "キャスト",
  staff: "スタッフ",
  director: "演出",
  organizer: "主催・制作",
};
export const PARTS: Part[] = ["cast", "staff", "director", "organizer"];

// フォームの parts(複数チェック)を検証して並べ直す。代表(default_part)は先頭
export function parseParts(values: FormDataEntryValue[]): Part[] {
  const picked = new Set(values.map(String));
  return PARTS.filter((p) => picked.has(p));
}

// 保存済みの parts(未移行の行は default_part だけ)
export function profileParts(profile: { parts?: Part[] | null; default_part: Part }): Part[] {
  return profile.parts && profile.parts.length > 0 ? profile.parts : [profile.default_part];
}

export const ROLE_LABEL: Record<OrgRole, string> = {
  owner: "オーナー",
  admin: "管理者",
  member: "メンバー",
};

export const ORG_KIND_LABEL: Record<OrgKind, string> = {
  troupe: "劇団",
  producer: "制作会社・団体",
  individual: "個人主催",
  other: "その他",
  personal: "個人(セルフ公演)",
};

export function isAdminRole(role: OrgRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

// 規約・プライバシーポリシーの版。改定時に上げると再同意を求める
export const TERMS_VERSION = "2026-09-13";
export const PRIVACY_VERSION = "2026-12-13";
