-- ZAGUMI精算: 操作者(core_profiles)への外部キーにインデックスを張る(Supabase パフォーマンスアドバイザ unindexed_foreign_keys)
create index if not exists py_idx_actual_entries_created_by on py_actual_entries (created_by);
create index if not exists py_idx_adjustments_created_by on py_adjustments (created_by);
create index if not exists py_idx_expense_claims_reviewed_by on py_expense_claims (reviewed_by);
create index if not exists py_idx_expense_claims_reimbursed_by on py_expense_claims (reimbursed_by);
create index if not exists py_idx_settlements_confirmed_by on py_settlements (confirmed_by);
create index if not exists py_idx_settlements_paid_by on py_settlements (paid_by);
