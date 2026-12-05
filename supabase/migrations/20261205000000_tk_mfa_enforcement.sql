-- 関係者ログインの2段階認証(TOTP)をDB層(RLS)でも強制する。
--
-- アプリ層(src/lib/auth.ts の getAppUser)でも同じ判定をしているが、ブラウザには anon キーと
-- ユーザーのアクセストークンがあるため、PostgREST を直接叩けばアプリ層を迂回できる。
-- RLS のロール判定はすべて tk_app_role() / tk_my_cast_ids() を経由しているので、
-- この2関数に「2段階認証を満たしているか」を加えることで全ポリシーに効かせる。
--
-- 満たしている = 次のいずれか
--   1. セッションが aal2(パスワード + 認証アプリのコードでログイン済み)
--   2. 認証アプリを登録しておらず、かつ2段階認証が必須のロール(admin)ではない
--
-- 必須ロールを変える場合は src/lib/auth.ts の MFA_REQUIRED_ROLES と揃えること。
-- 物販システムと共有の Supabase プロジェクトだが、変更するのは tk_ 関数のみで物販側には影響しない。
-- (契約ビュー tk_ticket_sales_by_cast_v1 はビュー所有者権限で動くため、この変更の影響を受けない)

create or replace function tk_mfa_satisfied() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or (
      not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      )
      and coalesce((select role from tk_app_users where user_id = auth.uid()), '') not in ('admin')
    )
$$;

-- 他の関数(security definer)からのみ使う
revoke execute on function tk_mfa_satisfied() from public, anon, authenticated;

create or replace function tk_app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from tk_app_users where user_id = auth.uid() and tk_mfa_satisfied()
$$;

create or replace function tk_my_cast_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from tk_casts where user_id = auth.uid() and tk_mfa_satisfied()
$$;
