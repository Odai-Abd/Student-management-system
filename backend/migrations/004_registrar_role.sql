BEGIN;

-- Add registrar consistently without deleting existing users or changing auth APIs.
DO $$
DECLARE
  role_constraint TEXT;
BEGIN
  FOR role_constraint IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'users'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', role_constraint);
  END LOOP;
END $$;

ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'registrar', 'instructor', 'student'));

COMMIT;
