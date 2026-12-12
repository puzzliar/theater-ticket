-- 予算・収支管理 + 経費精算 (docs/budget.md)
-- ※ Supabase プロジェクト wiqnmebudaadwqdaxwko に適用済み(version 20261212042413)
-- 公演(tk_events)単位で予算を立て、実績(入出金)を記録して収支を算出する。
-- 経費はキャスト/スタッフが申請 → 主催が承認/却下 → 承認分は実績(支出)に自動計上 → 精算(支払)済みにする。

-- ========== 予算項目 ==========
create table tk_budget_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  category text not null,
  name text not null,
  unit_price int check (unit_price is null or unit_price >= 0),  -- 任意: 単価
  quantity numeric check (quantity is null or quantity >= 0),     -- 任意: 数量(想定動員数など)
  amount int not null default 0 check (amount >= 0),             -- 予算額
  -- 実績をシステムから自動連動する項目: ticket_sales=チケット確定売上 / cast_guarantee=キャストギャラ見込み
  auto_source text check (auto_source in ('ticket_sales','cast_guarantee')),
  is_closed boolean not null default false,   -- 確定済み(着地見込みに実績値を採用)
  note text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tk_budget_items_event_idx on tk_budget_items (event_id, kind, sort_order);

-- ========== 経費申請 ==========
create table tk_expense_claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  budget_item_id uuid references tk_budget_items(id) on delete set null,  -- 承認時に主催が紐づけ
  claimant_user_id uuid not null references auth.users(id),
  claimant_name text not null default '',
  category text not null,
  description text not null,
  payee text not null default '',            -- 支払先(店名など)
  amount int not null check (amount > 0),
  spent_on date not null,
  receipt_path text,                          -- Storage: tk-receipts バケット内パス(任意)
  receipt_name text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','reimbursed')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_comment text not null default '',
  reimbursed_by uuid,
  reimbursed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'rejected' or review_comment <> '')
);
create index tk_expense_claims_event_idx on tk_expense_claims (event_id, status);
create index tk_expense_claims_claimant_idx on tk_expense_claims (claimant_user_id, created_at desc);

-- ========== 実績(入出金) ==========
create table tk_actual_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  budget_item_id uuid references tk_budget_items(id) on delete set null,  -- null = 予算外
  kind text not null check (kind in ('income','expense')),
  category text not null,
  description text not null default '',
  counterparty text not null default '',
  amount int not null check (amount > 0),
  occurred_on date not null default current_date,
  expense_claim_id uuid unique references tk_expense_claims(id) on delete cascade,  -- 経費精算由来
  created_by uuid,
  created_at timestamptz not null default now()
);
create index tk_actual_entries_event_idx on tk_actual_entries (event_id, occurred_on desc);

-- ========== RLS ==========
-- 書き込みはサーバー(service role)経由で行い、アプリ層でロール検証する。以下は直接アクセス時の防御。
alter table tk_budget_items enable row level security;
alter table tk_expense_claims enable row level security;
alter table tk_actual_entries enable row level security;

create policy tk_budget_items_admin_all on tk_budget_items
  for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');
create policy tk_actual_entries_admin_all on tk_actual_entries
  for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');
create policy tk_expense_claims_admin_all on tk_expense_claims
  for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');
-- 申請者は自分の申請のみ閲覧可
create policy tk_expense_claims_own_read on tk_expense_claims
  for select using (claimant_user_id = auth.uid());

-- ========== 領収書ストレージ(非公開) ==========
-- 閲覧はサーバーが権限確認のうえ短時間の署名付きURLを発行する。アップロードも署名付きURL経由。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tk-receipts', 'tk-receipts', false, 10485760,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
)
on conflict (id) do nothing;
