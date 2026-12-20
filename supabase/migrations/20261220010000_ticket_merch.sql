-- 座組物販 (docs/zagumi-merch.md)
-- ※ Supabase プロジェクト zagumi (whpbuqtnynhxejpbplpe) に適用済み(version 20261220062602)
-- 公演(座組)ごとにグッズを登録し、事前物販(オンライン決済・当日受け取り)と当日物販(受付での現金販売)を記録する。
-- 販売時の「物販バック」ルールを明細にスナップショット保存し、キャスト別の物販バックを
-- ZAGUMI精算(座組精算・予算。公演にチケットの公演を紐づけたとき)に自動連動する。

-- ========== 商品 ==========
create table tk_merch_products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  name text not null,
  description text not null default '',
  price int not null check (price >= 0),
  stock int check (stock is null or stock >= 0),                 -- 残在庫。null = 在庫管理しない(受注生産など)
  cast_id uuid references tk_casts(id) on delete set null,       -- キャスト個別商品(ブロマイド等)。バックはこのキャストに帰属
  -- 物販バック: none=なし / rate=売上×率 / fixed=1点あたり定額
  back_type text not null default 'none' check (back_type in ('none','rate','fixed')),
  back_rate numeric check (back_rate is null or (back_rate >= 0 and back_rate <= 1)),
  back_amount int check (back_amount is null or back_amount >= 0),
  channels text[] not null default '{online,door}',              -- online=事前物販 / door=当日物販
  max_per_order int not null default 10 check (max_per_order between 1 and 99),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (back_type <> 'rate' or back_rate is not null),
  check (back_type <> 'fixed' or back_amount is not null)
);
create index tk_merch_products_event_idx on tk_merch_products (event_id, sort_order);

-- ========== 物販注文 ==========
create table tk_merch_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null references tk_events(id) on delete cascade,
  channel text not null check (channel in ('online','door')),   -- online=事前物販 / door=当日物販
  cast_id uuid references tk_casts(id) on delete set null,       -- 扱い(ご案内キャスト)。null = 一般
  buyer_name text not null default '',
  buyer_email text,
  payment_method text not null check (payment_method in ('online','cash')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending','paid','refunded','cancelled')),
  status text not null default 'active' check (status in ('active','cancelled')),
  total int not null default 0 check (total >= 0),
  pickup_stage_id uuid references tk_stages(id) on delete set null,  -- 事前物販の受け取り予定ステージ
  fulfillment_status text not null default 'unfulfilled' check (fulfillment_status in ('unfulfilled','fulfilled')),
  fulfilled_at timestamptz,
  fulfilled_by uuid,
  provider text check (provider in ('stripe','mock','cash')),
  stripe_session_id text,                                         -- 直近の Checkout Session(支払い再開時に前のセッションを失効させる)
  stripe_payment_intent_id text,
  paid_at timestamptz,
  expires_at timestamptz,                                         -- 未決済のオンライン注文の在庫引当期限
  manage_token text unique not null default encode(extensions.gen_random_bytes(16),'hex'),
  created_by uuid,                                                -- 当日物販の登録スタッフ
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancel_reason text,
  refund_amount int not null default 0,
  stripe_refund_id text,
  created_at timestamptz not null default now()
);
create index tk_merch_orders_event_idx on tk_merch_orders (event_id, created_at desc);
create index tk_merch_orders_expiry_idx on tk_merch_orders (expires_at) where status = 'active' and payment_status = 'pending';

-- ========== 物販注文明細 ==========
create table tk_merch_order_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  order_id uuid not null references tk_merch_orders(id) on delete cascade,
  product_id uuid not null references tk_merch_products(id) on delete restrict,
  product_name text not null,                                     -- 販売時の商品名
  qty int not null check (qty > 0),
  unit_price int not null check (unit_price >= 0),
  back_cast_id uuid references tk_casts(id) on delete set null,   -- 物販バックの帰属キャスト(個別商品のキャスト or 注文の扱い)
  back_snapshot jsonb                                             -- 販売時のバックルール {back_type, back_rate, back_amount}
);
create index tk_merch_order_items_order_idx on tk_merch_order_items (order_id);
create index tk_merch_order_items_cast_idx on tk_merch_order_items (back_cast_id);
-- 外部キーの索引(削除時の走査を避ける)
create index tk_merch_order_items_product_idx on tk_merch_order_items (product_id);
create index tk_merch_products_cast_idx on tk_merch_products (cast_id);
create index tk_merch_orders_cast_idx on tk_merch_orders (cast_id);
create index tk_merch_orders_pickup_stage_idx on tk_merch_orders (pickup_stage_id);

-- ========== 在庫のアトミック引当・復元(service role専用) ==========
-- p_items: [{"product_id": uuid, "qty": int}, ...]
-- 1つでも不足があれば例外 'MERCH_OUT_OF_STOCK:<product_id>' で全体をロールバックする
create function tk_merch_consume_stock(p_items jsonb)
returns void language plpgsql set search_path = public as $$
declare r record;
begin
  for r in
    select (e->>'product_id')::uuid as pid, sum((e->>'qty')::int) as qty
    from jsonb_array_elements(p_items) e
    group by 1 order by 1
  loop
    update tk_merch_products
      set stock = stock - r.qty, updated_at = now()
      where id = r.pid and stock is not null and stock >= r.qty;
    if not found then
      perform 1 from tk_merch_products where id = r.pid and stock is null;
      if not found then
        raise exception 'MERCH_OUT_OF_STOCK:%', r.pid;
      end if;
    end if;
  end loop;
end $$;

create function tk_merch_restore_stock(p_items jsonb)
returns void language plpgsql set search_path = public as $$
declare r record;
begin
  for r in
    select (e->>'product_id')::uuid as pid, sum((e->>'qty')::int) as qty
    from jsonb_array_elements(p_items) e
    group by 1 order by 1
  loop
    update tk_merch_products
      set stock = stock + r.qty, updated_at = now()
      where id = r.pid and stock is not null;
  end loop;
end $$;

revoke execute on function tk_merch_consume_stock(jsonb) from public, anon, authenticated;
revoke execute on function tk_merch_restore_stock(jsonb) from public, anon, authenticated;

-- ========== ZAGUMI精算の予算: 物販連動 ==========
alter table py_budget_items drop constraint if exists py_budget_items_auto_source_check;
alter table py_budget_items add constraint py_budget_items_auto_source_check
  check (auto_source in ('ticket_sales','cast_guarantee','merch_sales','merch_back'));

-- ========== RLS ==========
-- 書き込みはサーバー(service role)経由。以下は直接アクセス時の防御。
alter table tk_merch_products enable row level security;
alter table tk_merch_orders enable row level security;
alter table tk_merch_order_items enable row level security;

create policy tk_merch_products_public_read on tk_merch_products
  for select using (exists (select 1 from tk_events e where e.id = event_id and (e.is_published or (select tk_app_role()) in ('admin','staff','cast'))));
create policy tk_merch_products_admin_all on tk_merch_products
  for all using ((select tk_app_role()) = 'admin') with check ((select tk_app_role()) = 'admin');

-- 注文: admin/staff は閲覧可(キャスト別集計UIはアプリ層で staff に提供しない)
create policy tk_merch_orders_admin_all on tk_merch_orders
  for all using ((select tk_app_role()) = 'admin') with check ((select tk_app_role()) = 'admin');
create policy tk_merch_orders_staff_read on tk_merch_orders
  for select using ((select tk_app_role()) = 'staff');
create policy tk_merch_order_items_admin_staff_read on tk_merch_order_items
  for select using ((select tk_app_role()) in ('admin','staff'));
-- キャストは自分に帰属する明細のみ(他キャストの売上は不可視)
create policy tk_merch_order_items_cast_read on tk_merch_order_items
  for select using (back_cast_id in (select tk_my_cast_ids()));
