-- 2026-12-13: マイスケジュール/マイシフト(/me)の「連携のおすすめ」(Google カレンダー・LINE)を、
-- 本人が「連携しない」を選ぶまで出し続けるため、選んだ日時を保存する列を追加する。
-- NULL = まだ選んでいない(未連携なら案内を出す)。設定画面からはいつでも連携できる。
alter table rh_profile_settings
  add column if not exists google_calendar_nudge_dismissed_at timestamptz,
  add column if not exists line_nudge_dismissed_at timestamptz;
