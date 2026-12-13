-- 2026-12-13: ZAGUMI 専用の Supabase プロジェクト `zagumi`(whpbuqtnynhxejpbplpe、東京)を新設。
-- 旧 puzzliar's Project(wiqnmebudaadwqdaxwko)から core_ / rh_ / tk_ を分離するため、本ディレクトリのマイグレーションを
-- 順に適用した(rh_ v0.1 の 20260913014122 / 20260913014247 は v2 で全面置換されるため適用しない)。
-- 20261102010000 のうち旧プロジェクト固有の関数(update_updated_at, blog_posts_set_updated_at)に対する alter は対象外。
-- 新プロジェクトは「新規テーブルの RLS 自動有効化」を ON にしているため、そのイベントトリガー関数の RPC 実行を遮断する。
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
