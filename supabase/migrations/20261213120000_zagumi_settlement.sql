-- 座組精算 (docs/zagumi-settlement.md)
-- 公演終了後、座組メンバー(キャスト・スタッフ)ごとに
--   報酬(固定ギャラ + チケットバック + 報酬調整) − 源泉徴収 + 立替経費 − 控除(キャスト代払いの立替分など)
-- を差し引き計算し、精算書として確定 → 精算完了(支払/徴収)まで管理する。

-- ========== 座組メンバー ==========
-- キャストは tk_casts と 1:1(cast_id)。スタッフ等は cast_id なしで登録し、任意でアカウント(user_id)を紐づける。
create table tk_zagumi_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  cast_id uuid unique references tk_casts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,  -- スタッフのアカウント(キャストは tk_casts.user_id を使う)
  name text not null,
  role_label text not null default '',          -- 役割(出演/演出/照明/制作 など)
  base_fee int not null default 0 check (base_fee >= 0),  -- 固定ギャラ(出演料・スタッフ費)
  withholding boolean not null default true,    -- 報酬分に源泉徴収を行う(個人への報酬)
  note text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cast_id is null or user_id is null)
);
create index tk_zagumi_members_event_idx on tk_zagumi_members (event_id, sort_order);
create unique index tk_zagumi_members_event_user_uq on tk_zagumi_members (event_id, user_id) where user_id is not null;

-- ========== 調整(手入力の明細行) ==========
-- fee: 報酬(源泉対象。物販バック・手当など) / reimbursement: 実費精算(源泉対象外) / deduction: 控除・請求(前払い・ノルマ不足分など)
create table tk_zagumi_adjustments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  member_id uuid not null references tk_zagumi_members(id) on delete cascade,
  kind text not null check (kind in ('fee','reimbursement','deduction')),
  label text not null,
  amount int not null check (amount > 0),
  note text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);
create index tk_zagumi_adjustments_member_idx on tk_zagumi_adjustments (member_id, created_at);

-- ========== 精算書(確定スナップショット) ==========
-- 確定時点の明細を lines に保存し、後からルールやデータが変わっても精算書を再現できるようにする。
-- 確定を取り消すと行ごと削除(未完了のみ)。精算完了(paid)後は変更不可。
create table tk_zagumi_settlements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  member_id uuid not null unique references tk_zagumi_members(id) on delete restrict,
  status text not null default 'confirmed' check (status in ('confirmed','paid')),
  calc_version int not null default 1,
  member_name text not null,
  role_label text not null default '',
  lines jsonb not null,
  gross_fee int not null,          -- 報酬合計(源泉対象)
  withholding_tax int not null,    -- 源泉徴収税額
  reimbursement int not null,      -- 立替・実費の支払
  deduction int not null,          -- 控除・請求
  net_amount int not null,         -- 差引(+: 主催→メンバーへ支払 / −: メンバーから徴収)
  claim_ids uuid[] not null default '{}',   -- 本精算で支払う経費申請(完了時に精算済みにする)
  order_ids uuid[] not null default '{}',   -- 本精算で相殺するキャスト代払い(主催と精算)の注文(完了時に支払済みにする)
  confirmed_by uuid,
  confirmed_at timestamptz not null default now(),
  paid_by uuid,
  paid_at timestamptz,
  payment_note text not null default ''
);
create index tk_zagumi_settlements_event_idx on tk_zagumi_settlements (event_id);

-- ========== RLS ==========
-- 書き込みはサーバー(service role)経由。以下は直接アクセス時の防御。
alter table tk_zagumi_members enable row level security;
alter table tk_zagumi_adjustments enable row level security;
alter table tk_zagumi_settlements enable row level security;

create policy tk_zagumi_members_admin_all on tk_zagumi_members
  for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');
create policy tk_zagumi_adjustments_admin_all on tk_zagumi_adjustments
  for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');
create policy tk_zagumi_settlements_admin_all on tk_zagumi_settlements
  for all using (tk_app_role() = 'admin') with check (tk_app_role() = 'admin');

-- 本人は自分の精算書(確定済み)のみ閲覧可。他メンバーの行は不可視
-- (tk_zagumi_members は admin 専用RLSのため、本人判定は security definer 関数で行う)
create function tk_my_zagumi_member_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.id from tk_zagumi_members m
  left join tk_casts c on c.id = m.cast_id
  where m.user_id = auth.uid() or c.user_id = auth.uid()
$$;

create policy tk_zagumi_settlements_own_read on tk_zagumi_settlements
  for select using (member_id in (select tk_my_zagumi_member_ids()));
