-- DESTRUCTIVE RESET:
-- Before running this script, create a full Supabase/PostgreSQL backup and verify
-- that this is the intended database environment. This script keeps only
-- lina.haddad@university.edu as an active admin and removes all other demo data.
--
-- Safety review:
-- 1. Run this script once with the SET LOCAL line below commented out.
-- 2. Review the "RESET ROW COUNTS BEFORE" result set.
-- 3. After review, uncomment SET LOCAL app.reset_confirmed = 'true'; and rerun
--    the script. The transaction will rollback instead of deleting anything
--    if approval has not been explicitly enabled.

BEGIN;

-- Explicit approval required; leave commented for the preview-only run.
-- SET LOCAL app.reset_confirmed = 'true';

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Review counts before any destructive change.
SELECT
  (SELECT count(*) FROM attendance_records) AS attendance_records,
  (SELECT count(*) FROM attendance_sessions) AS attendance_sessions,
  (SELECT count(*) FROM grades) AS grades,
  (SELECT count(*) FROM enrollments) AS enrollments,
  (SELECT count(*) FROM course_prerequisites) AS course_prerequisites,
  (SELECT count(*) FROM sections) AS sections,
  (SELECT count(*) FROM students) AS students,
  (SELECT count(*) FROM instructors) AS instructors,
  (SELECT count(*) FROM courses) AS courses,
  (SELECT count(*) FROM terms) AS terms,
  (SELECT count(*) FROM majors) AS majors,
  (SELECT count(*) FROM departments) AS departments,
  (SELECT count(*) FROM audit_logs) AS audit_logs,
  (SELECT count(*) FROM users) AS users;

DO $$
BEGIN
  IF coalesce(current_setting('app.reset_confirmed', true), '') <> 'true' THEN
    RAISE EXCEPTION
      'RESET NOT APPROVED: review the counts above, then uncomment SET LOCAL app.reset_confirmed = ''true'' and rerun';
  END IF;
END $$;

-- Ensure the retained account exists. Existing Lina keeps any existing password;
-- a missing account is created with the demo password Admin123!.
INSERT INTO users (
  full_name,
  email,
  password_hash,
  role,
  phone,
  address,
  status
)
VALUES (
  'Lina Haddad',
  'lina.haddad@university.edu',
  crypt('Admin123!', gen_salt('bf', 10)),
  'admin',
  '+962790001000',
  'Amman, Jordan',
  'active'
)
ON CONFLICT (email) DO UPDATE
SET
  role = 'admin',
  status = 'active';

-- Delete dependent/demo data in foreign-key-safe order.
DELETE FROM attendance_records;
DELETE FROM grades;
DELETE FROM attendance_sessions;
DELETE FROM enrollments;
DELETE FROM course_prerequisites;
DELETE FROM sections;
DELETE FROM students;
DELETE FROM instructors;
DELETE FROM courses;
DELETE FROM terms;
DELETE FROM majors;
DELETE FROM departments;
DELETE FROM audit_logs;

-- Remove every retained-account reference and every user except Lina.
UPDATE grades
SET updated_by = NULL
WHERE updated_by IS NOT NULL;

UPDATE attendance_sessions
SET created_by = NULL
WHERE created_by IS NOT NULL;

UPDATE attendance_records
SET updated_by = NULL
WHERE updated_by IS NOT NULL;

UPDATE audit_logs
SET actor_user_id = NULL
WHERE actor_user_id IS NOT NULL;

DELETE FROM users
WHERE lower(email) <> 'lina.haddad@university.edu';

-- Verify the final state before COMMIT.
SELECT
  (SELECT count(*) FROM users) AS users,
  (SELECT count(*) FROM users WHERE role <> 'admin') AS non_admin_users,
  (SELECT count(*) FROM users
   WHERE lower(email) = 'lina.haddad@university.edu'
     AND role = 'admin'
     AND status = 'active') AS retained_active_admin,
  (SELECT count(*) FROM attendance_records) AS attendance_records,
  (SELECT count(*) FROM attendance_sessions) AS attendance_sessions,
  (SELECT count(*) FROM grades) AS grades,
  (SELECT count(*) FROM enrollments) AS enrollments,
  (SELECT count(*) FROM course_prerequisites) AS course_prerequisites,
  (SELECT count(*) FROM sections) AS sections,
  (SELECT count(*) FROM students) AS students,
  (SELECT count(*) FROM instructors) AS instructors,
  (SELECT count(*) FROM courses) AS courses,
  (SELECT count(*) FROM terms) AS terms,
  (SELECT count(*) FROM majors) AS majors,
  (SELECT count(*) FROM departments) AS departments,
  (SELECT count(*) FROM audit_logs) AS audit_logs;

COMMIT;
