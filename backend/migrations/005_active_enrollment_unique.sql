BEGIN;

ALTER TABLE enrollments
  DROP CONSTRAINT IF EXISTS enrollments_student_id_section_id_key;

DROP INDEX IF EXISTS enrollments_student_id_section_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_one_active_section_per_student
  ON enrollments(student_id, section_id)
  WHERE status = 'enrolled' AND is_active = true AND deleted_at IS NULL;

COMMIT;
