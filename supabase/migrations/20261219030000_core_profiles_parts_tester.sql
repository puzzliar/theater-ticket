-- 2026-12-19: 「主な関わり方」を複数選択にする(parts)。default_part は従来どおり代表の 1 つとして残す
-- (招待参加時の初期区分などで使う)。代表は cast → staff → director → organizer の順で最初に選んだもの。
-- あわせて、運営が指定したテスト用アカウントを主催者コードなしで座組を作れるようにする(is_tester)。
alter table core_profiles
  add column if not exists parts text[] not null default '{}',
  add column if not exists is_tester boolean not null default false;

alter table core_profiles drop constraint if exists core_profiles_parts_check;
alter table core_profiles
  add constraint core_profiles_parts_check check (parts <@ array['cast', 'staff', 'director', 'organizer']::text[]);

update core_profiles set parts = array[default_part] where cardinality(parts) = 0;
