# Supabase migration 002

Run this migration once against the same database used by the backend:

```bash
cd backend
node migrations/run_migration.js
```

For the Supabase SQL editor, open `002_attendance_and_registrar.sql` and run it once. The migration is additive and wraps changes in a transaction; it does not delete existing rows.

After deploying the enrollment reactivation changes, run `005_active_enrollment_unique.sql` once:

```bash
node migrations/run_migration.js migrations/005_active_enrollment_unique.sql
```

It replaces the full student/section uniqueness rule with uniqueness for active enrollments, preserving dropped enrollment history.

## Attendance and integrity migration 006

After migrations 002-005 are applied, back up the target database, then run:

```bash
node migrations/run_migration.js migrations/006_attendance_and_grade_integrity.sql
```

For Supabase, run the complete `006_attendance_and_grade_integrity.sql` file in the SQL Editor. Its range/time `CHECK` constraints and history-protecting foreign keys are added `NOT VALID`: existing rows are not scanned during deployment, while new and updated rows are checked. After reviewing legacy data, validate each constraint with `ALTER TABLE <table> VALIDATE CONSTRAINT <constraint>`. The foreign keys use immediate `ON DELETE RESTRICT` behavior; they are not deferrable.

Verify with:

```sql
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'users'::regclass AND contype = 'c';

SELECT * FROM attendance_sessions LIMIT 1;
SELECT * FROM attendance_records LIMIT 1;
SELECT id, workflow_status FROM grades LIMIT 10;
```
