-- チケット側: 公演の予算・実績・経費精算(旧プロジェクトでは budget_and_expense_claims として適用済み。
-- 新プロジェクト zagumi には 20261213 の security_performance_hardening_and_budget に含めて適用)
create table tk_budget_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  category text not null,
  name text not null,
  unit_price integer check (unit_price is null or unit_price >= 0),
  quantity numeric check (quantity is null or quantity >= 0),
  amount integer not null default 0 check (amount >= 0),
  auto_source text check (auto_source in ('ticket_sales','cast_guarantee')),
  is_closed boolean not null default false,
  note text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tk_budget_items_event_idx on tk_budget_items (event_id, kind, sort_order);

create table tk_expense_claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  budget_item_id uuid references tk_budget_items(id) on delete set null,
  claimant_user_id uuid not null references auth.users(id),
  claimant_name text not null default '',
  category text not null,
  description text not null,
  payee text not null default '',
  amount integer not null check (amount > 0),
  spent_on date not null,
  receipt_path text,
  receipt_name text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','reimbursed')),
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

create table tk_actual_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  budget_item_id uuid references tk_budget_items(id) on delete set null,
  kind text not null check (kind in ('income','expense')),
  category text not null,
  description text not null default '',
  counterparty text not null default '',
  amount integer not null check (amount > 0),
  occurred_on date not null default current_date,
  expense_claim_id uuid unique references tk_expense_claims(id) on delete cascade,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index tk_actual_entries_event_idx on tk_actual_entries (event_id, occurred_on desc);

alter table tk_budget_items enable row level security;
alter table tk_expense_claims enable row level security;
alter table tk_actual_entries enable row level security;
create policy tk_budget_items_admin_all on tk_budget_items for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');
create policy tk_expense_claims_admin_all on tk_expense_claims for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');
create policy tk_expense_claims_own_read on tk_expense_claims for select using (claimant_user_id = (select auth.uid()));
create policy tk_actual_entries_admin_all on tk_actual_entries for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');

-- 領収書(非公開。service role 経由で署名付き URL を発行)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tk-receipts', 'tk-receipts', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do nothing;
