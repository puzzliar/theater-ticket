-- ZAGUMI精算 (docs/pay.md)
-- 予算・収支、経費精算、座組精算を、チケットから独立したサービスとして ZAGUMI 共通の座組(core_ 組織 + rh_productions)に乗せる。
-- チケット(tk_)の売上・扱い・キャスト代払いは、公演がチケットの公演に紐づいているとき(rh_productions.tk_event_id)だけ連動する。
--
-- 旧チケット側の tk_budget_items / tk_actual_entries / tk_expense_claims は本サービスに置き換えるため削除する
-- (新プロジェクト zagumi では 0 件のまま。旧バケット tk-receipts も空なので、ダッシュボードから削除してよい)。

drop table if exists tk_actual_entries, tk_expense_claims, tk_budget_items cascade;

-- ========== 予算項目 ==========
create table py_budget_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core_organizations(id) on delete cascade,
  production_id uuid not null references rh_productions(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  category text not null,
  name text not null,
  unit_price integer check (unit_price is null or unit_price >= 0),  -- 任意: 単価
  quantity numeric check (quantity is null or quantity >= 0),         -- 任意: 数量(想定動員数など)
  amount integer not null default 0 check (amount >= 0),             -- 予算額
  -- 実績をシステムから自動連動する項目: ticket_sales=チケット確定売上 / cast_guarantee=キャストギャラ見込み
  auto_source text check (auto_source in ('ticket_sales','cast_guarantee')),
  is_closed boolean not null default false,                          -- 確定済み(着地見込みに実績値を採用)
  note text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index py_idx_budget_items_production on py_budget_items (production_id, kind, sort_order);
create index py_idx_budget_items_org on py_budget_items (org_id);

-- ========== 経費申請 ==========
create table py_expense_claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core_organizations(id) on delete cascade,
  production_id uuid not null references rh_productions(id) on delete cascade,
  budget_item_id uuid references py_budget_items(id) on delete set null,  -- 承認時に主催が紐づけ
  claimant_profile_id uuid not null references core_profiles(id) on delete cascade,
  claimant_name text not null default '',
  category text not null,
  description text not null,
  payee text not null default '',            -- 支払先(店名など)
  amount integer not null check (amount > 0),
  spent_on date not null,
  receipt_path text,                          -- Storage: py-receipts バケット内のパス(任意)
  receipt_name text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','reimbursed')),
  reviewed_by uuid references core_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_comment text not null default '',
  reimbursed_by uuid references core_profiles(id) on delete set null,
  reimbursed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'rejected' or review_comment <> '')
);
create index py_idx_expense_claims_production on py_expense_claims (production_id, status);
create index py_idx_expense_claims_claimant on py_expense_claims (claimant_profile_id, created_at desc);
create index py_idx_expense_claims_org on py_expense_claims (org_id);
create index py_idx_expense_claims_budget_item on py_expense_claims (budget_item_id);

-- ========== 実績(入出金) ==========
create table py_actual_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core_organizations(id) on delete cascade,
  production_id uuid not null references rh_productions(id) on delete cascade,
  budget_item_id uuid references py_budget_items(id) on delete set null,  -- null = 予算外
  kind text not null check (kind in ('income','expense')),
  category text not null,
  description text not null default '',
  counterparty text not null default '',
  amount integer not null check (amount > 0),
  occurred_on date not null default current_date,
  expense_claim_id uuid unique references py_expense_claims(id) on delete cascade,  -- 経費精算由来
  created_by uuid references core_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index py_idx_actual_entries_production on py_actual_entries (production_id, occurred_on desc);
create index py_idx_actual_entries_org on py_actual_entries (org_id);
create index py_idx_actual_entries_budget_item on py_actual_entries (budget_item_id);

-- ========== 座組精算: メンバー ==========
-- 公演の参加者(rh_participants)から取り込む。参加者でない支払先(外部スタッフ等)は名前だけで登録でき、任意で ZAGUMIアカウント(profile_id)に紐づける。
-- 本人のアカウントは coalesce(参加者の profile_id, profile_id) で解決する(仮メンバーが後から登録しても追従する)。
-- tk_cast_id: 紐づいたチケットの公演のキャスト。チケットバックとキャスト代払いの取得元
create table py_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core_organizations(id) on delete cascade,
  production_id uuid not null references rh_productions(id) on delete cascade,
  participant_id uuid references rh_participants(id) on delete set null,
  profile_id uuid references core_profiles(id) on delete set null,
  tk_cast_id uuid references tk_casts(id) on delete set null,
  name text not null,
  role_label text not null default '',
  base_fee integer not null default 0 check (base_fee >= 0),   -- 固定ギャラ(出演料・スタッフ費)
  withholding boolean not null default true,                   -- 報酬分に源泉徴収を行う(個人への報酬)
  note text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index py_idx_members_production on py_members (production_id, sort_order);
create index py_idx_members_org on py_members (org_id);
create unique index py_uq_members_participant on py_members (production_id, participant_id) where participant_id is not null;
create unique index py_uq_members_profile on py_members (production_id, profile_id) where profile_id is not null;
create unique index py_uq_members_tk_cast on py_members (production_id, tk_cast_id) where tk_cast_id is not null;
create index py_idx_members_participant on py_members (participant_id);
create index py_idx_members_profile on py_members (profile_id);
create index py_idx_members_tk_cast on py_members (tk_cast_id);

-- ========== 座組精算: 調整(手入力の明細行) ==========
-- fee: 報酬(源泉対象。物販バック・手当など) / reimbursement: 実費(源泉対象外) / deduction: 控除・請求(前払い・ノルマ不足分など)
create table py_adjustments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core_organizations(id) on delete cascade,
  production_id uuid not null references rh_productions(id) on delete cascade,
  member_id uuid not null references py_members(id) on delete cascade,
  kind text not null check (kind in ('fee','reimbursement','deduction')),
  label text not null,
  amount integer not null check (amount > 0),
  note text not null default '',
  created_by uuid references core_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index py_idx_adjustments_member on py_adjustments (member_id, created_at);
create index py_idx_adjustments_production on py_adjustments (production_id);
create index py_idx_adjustments_org on py_adjustments (org_id);

-- ========== 座組精算: 精算書(確定スナップショット) ==========
-- 確定時点の明細を lines に保存し、後からルールやデータが変わっても精算書を再現できるようにする。
-- 確定を取り消すと行ごと削除(未完了のみ)。精算完了(paid)後は変更不可。
create table py_settlements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references core_organizations(id) on delete cascade,
  production_id uuid not null references rh_productions(id) on delete cascade,
  member_id uuid not null unique references py_members(id) on delete restrict,
  status text not null default 'confirmed' check (status in ('confirmed','paid')),
  calc_version integer not null default 1,
  member_name text not null,
  role_label text not null default '',
  lines jsonb not null,
  gross_fee integer not null,          -- 報酬合計(源泉対象)
  withholding_tax integer not null,    -- 源泉徴収税額
  reimbursement integer not null,      -- 立替・実費の支払
  deduction integer not null,          -- 控除・請求
  net_amount integer not null,         -- 差引(+: 主催→メンバーへ支払 / −: メンバーから徴収)
  claim_ids uuid[] not null default '{}',   -- 本精算で支払う経費申請(完了時に精算済みにする)
  order_ids uuid[] not null default '{}',   -- 本精算で相殺するキャスト代払い(主催と精算)の注文(完了時に支払済みにする)
  confirmed_by uuid references core_profiles(id) on delete set null,
  confirmed_at timestamptz not null default now(),
  paid_by uuid references core_profiles(id) on delete set null,
  paid_at timestamptz,
  payment_note text not null default ''
);
create index py_idx_settlements_production on py_settlements (production_id);
create index py_idx_settlements_org on py_settlements (org_id);

-- ========== RLS ==========
-- 書き込みはサーバー(service role)経由で行い、アプリ層で権限を確認する。以下は直接アクセス時の防御。
-- 主催 = 公演の組織の owner/admin(core_is_admin)
alter table py_budget_items enable row level security;
alter table py_expense_claims enable row level security;
alter table py_actual_entries enable row level security;
alter table py_members enable row level security;
alter table py_adjustments enable row level security;
alter table py_settlements enable row level security;

create policy py_budget_items_admin_all on py_budget_items
  for all using (core_is_admin(org_id)) with check (core_is_admin(org_id));
create policy py_actual_entries_admin_all on py_actual_entries
  for all using (core_is_admin(org_id)) with check (core_is_admin(org_id));
create policy py_members_admin_all on py_members
  for all using (core_is_admin(org_id)) with check (core_is_admin(org_id));
create policy py_adjustments_admin_all on py_adjustments
  for all using (core_is_admin(org_id)) with check (core_is_admin(org_id));

-- 経費申請: 主催は全件、申請者は自分の申請のみ閲覧(SELECT のポリシーを 1 本にするため、書き込みは操作ごとに分ける)
create policy py_expense_claims_read on py_expense_claims
  for select using (core_is_admin(org_id) or claimant_profile_id = (select auth.uid()));
create policy py_expense_claims_admin_insert on py_expense_claims for insert with check (core_is_admin(org_id));
create policy py_expense_claims_admin_update on py_expense_claims for update using (core_is_admin(org_id)) with check (core_is_admin(org_id));
create policy py_expense_claims_admin_delete on py_expense_claims for delete using (core_is_admin(org_id));

-- 精算書: 主催は全件、本人は自分の精算書のみ閲覧(他メンバーの行は不可視)
create function py_my_member_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.id from py_members m
  left join rh_participants p on p.id = m.participant_id
  where coalesce(p.profile_id, m.profile_id) = auth.uid()
$$;
revoke execute on function public.py_my_member_ids() from public, anon;
grant execute on function public.py_my_member_ids() to authenticated, service_role;

create policy py_settlements_read on py_settlements
  for select using (core_is_admin(org_id) or member_id in (select py_my_member_ids()));
create policy py_settlements_admin_insert on py_settlements for insert with check (core_is_admin(org_id));
create policy py_settlements_admin_update on py_settlements for update using (core_is_admin(org_id)) with check (core_is_admin(org_id));
create policy py_settlements_admin_delete on py_settlements for delete using (core_is_admin(org_id));

-- ========== 領収書ストレージ(非公開) ==========
-- 閲覧はサーバーが権限を確認して短時間の署名付き URL を発行する。アップロードも署名付き URL 経由。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'py-receipts', 'py-receipts', false, 10485760,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
)
on conflict (id) do nothing;
