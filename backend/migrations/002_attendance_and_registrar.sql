BEGIN;

-- Add registrar role without dropping existing users or constraints.
DO $$
DECLARE
  role_constraint TEXT;
BEGIN
  SELECT conname
  INTO role_constraint
  FROM pg_constraint
  WHERE conrelid = 'users'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%role%'
  LIMIT 1;

  IF role_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', role_constraint);
  END IF;
END $$;

ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'registrar', 'instructor', 'student'));

ALTER TABLE sections
  ADD COLUMN IF NOT EXISTS department_id UUID;

UPDATE sections sec
SET department_id = c.department_id
FROM courses c
WHERE sec.course_id = c.id
  AND sec.department_id IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'sections'::regclass
      AND conname = 'sections_department_id_fkey'
  ) THEN
    ALTER TABLE sections
      ADD CONSTRAINT sections_department_id_fkey
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sections_department_id ON sections(department_id);
ALTER TABLE sections
  ALTER COLUMN department_id SET NOT NULL;

CREATE TABLE IF NOT EXISTS attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  topic TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, session_date)
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL CHECK (status IN ('present', 'absent', 'excused')),
  note TEXT,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_section_date
  ON attendance_sessions(section_id, session_date);
CREATE INDEX IF NOT EXISTS idx_attendance_records_session
  ON attendance_records(session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_student
  ON attendance_records(student_id);

ALTER TABLE grades
  ADD COLUMN IF NOT EXISTS workflow_status VARCHAR(20) NOT NULL DEFAULT 'published';

UPDATE grades
SET workflow_status = 'published'
WHERE workflow_status IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'grades'::regclass
      AND conname = 'grades_workflow_status_check'
  ) THEN
    ALTER TABLE grades
      ADD CONSTRAINT grades_workflow_status_check
      CHECK (workflow_status IN ('draft', 'submitted', 'locked', 'published'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_grades_workflow_status ON grades(workflow_status);

COMMIT;
