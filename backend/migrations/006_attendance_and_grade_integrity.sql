BEGIN;

-- Keep historical rows in place. NOT VALID skips the initial table scan but
-- enforces each check on rows inserted or updated after this migration.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grades'::regclass
      AND conname = 'grades_midterm_range_006_check'
  ) THEN
    ALTER TABLE grades
      ADD CONSTRAINT grades_midterm_range_006_check
      CHECK (midterm IS NULL OR midterm BETWEEN 0 AND 40) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grades'::regclass
      AND conname = 'grades_final_range_006_check'
  ) THEN
    ALTER TABLE grades
      ADD CONSTRAINT grades_final_range_006_check
      CHECK (final IS NULL OR final BETWEEN 0 AND 60) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grades'::regclass
      AND conname = 'grades_total_range_006_check'
  ) THEN
    ALTER TABLE grades
      ADD CONSTRAINT grades_total_range_006_check
      CHECK (total IS NULL OR total BETWEEN 0 AND 100) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grades'::regclass
      AND conname = 'grades_grade_points_range_006_check'
  ) THEN
    ALTER TABLE grades
      ADD CONSTRAINT grades_grade_points_range_006_check
      CHECK (grade_points IS NULL OR grade_points BETWEEN 0 AND 4) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'sections'::regclass
      AND conname = 'sections_time_range_006_check'
  ) THEN
    ALTER TABLE sections
      ADD CONSTRAINT sections_time_range_006_check
      CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time) NOT VALID;
  END IF;
END;
$$;

-- Migration 003 protects core academic relationships but leaves the following
-- history-bearing grade and attendance FKs with cascading delete behavior.
-- Replacing those FKs prevents hard deletes from silently erasing audit data.
DO $$
DECLARE
  old_fk RECORD;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'grades'::regclass
      AND conname = 'grades_enrollment_delete_restrict_006'
      AND contype = 'f'
      AND confdeltype = 'r'
  ) THEN
    FOR old_fk IN
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'grades'::regclass
        AND confrelid = 'enrollments'::regclass
        AND contype = 'f'
    LOOP
      EXECUTE format('ALTER TABLE grades DROP CONSTRAINT %I', old_fk.conname);
    END LOOP;
    ALTER TABLE grades
      ADD CONSTRAINT grades_enrollment_delete_restrict_006
      FOREIGN KEY (enrollment_id) REFERENCES enrollments(id)
      ON DELETE RESTRICT NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'attendance_sessions'::regclass
      AND conname = 'attendance_session_section_delete_restrict_006'
      AND contype = 'f'
      AND confdeltype = 'r'
  ) THEN
    FOR old_fk IN
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'attendance_sessions'::regclass
        AND confrelid = 'sections'::regclass
        AND contype = 'f'
    LOOP
      EXECUTE format('ALTER TABLE attendance_sessions DROP CONSTRAINT %I', old_fk.conname);
    END LOOP;
    ALTER TABLE attendance_sessions
      ADD CONSTRAINT attendance_session_section_delete_restrict_006
      FOREIGN KEY (section_id) REFERENCES sections(id)
      ON DELETE RESTRICT NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'attendance_records'::regclass
      AND conname = 'attendance_record_session_delete_restrict_006'
      AND contype = 'f'
      AND confdeltype = 'r'
  ) THEN
    FOR old_fk IN
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'attendance_records'::regclass
        AND confrelid = 'attendance_sessions'::regclass
        AND contype = 'f'
    LOOP
      EXECUTE format('ALTER TABLE attendance_records DROP CONSTRAINT %I', old_fk.conname);
    END LOOP;
    ALTER TABLE attendance_records
      ADD CONSTRAINT attendance_record_session_delete_restrict_006
      FOREIGN KEY (session_id) REFERENCES attendance_sessions(id)
      ON DELETE RESTRICT NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'attendance_records'::regclass
      AND conname = 'attendance_record_student_delete_restrict_006'
      AND contype = 'f'
      AND confdeltype = 'r'
  ) THEN
    FOR old_fk IN
      SELECT conname FROM pg_constraint
      WHERE conrelid = 'attendance_records'::regclass
        AND confrelid = 'students'::regclass
        AND contype = 'f'
    LOOP
      EXECUTE format('ALTER TABLE attendance_records DROP CONSTRAINT %I', old_fk.conname);
    END LOOP;
    ALTER TABLE attendance_records
      ADD CONSTRAINT attendance_record_student_delete_restrict_006
      FOREIGN KEY (student_id) REFERENCES students(id)
      ON DELETE RESTRICT NOT VALID;
  END IF;
END;
$$;

COMMIT;
