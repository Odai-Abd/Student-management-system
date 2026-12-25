BEGIN;

-- 003: Soft delete and academic foreign-key integrity
-- This migration is additive and does not remove existing rows or constraints
-- beyond replacing the named relationships below with RESTRICT variants.

ALTER TABLE departments ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE departments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE majors ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE majors ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE courses ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE courses ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE terms ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
UPDATE terms SET is_active = true WHERE is_active IS NULL;

ALTER TABLE sections ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE sections ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE instructors ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE instructors ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE students ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE students ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE course_prerequisites ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE course_prerequisites ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

UPDATE users SET is_active = (status = 'active') WHERE is_active IS NULL;
UPDATE students SET is_active = (academic_status = 'active') WHERE is_active IS NULL;

-- Replace cascade/random-delete behavior on core academic relationships.
ALTER TABLE majors DROP CONSTRAINT IF EXISTS majors_department_id_fkey;
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_user_id_fkey;
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_major_id_fkey;
ALTER TABLE instructors DROP CONSTRAINT IF EXISTS instructors_user_id_fkey;
ALTER TABLE instructors DROP CONSTRAINT IF EXISTS instructors_department_id_fkey;
ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_department_id_fkey;
ALTER TABLE sections DROP CONSTRAINT IF EXISTS sections_course_id_fkey;
ALTER TABLE sections DROP CONSTRAINT IF EXISTS sections_department_id_fkey;
ALTER TABLE sections DROP CONSTRAINT IF EXISTS sections_term_id_fkey;
ALTER TABLE sections DROP CONSTRAINT IF EXISTS sections_instructor_id_fkey;
ALTER TABLE enrollments DROP CONSTRAINT IF EXISTS enrollments_student_id_fkey;
ALTER TABLE enrollments DROP CONSTRAINT IF EXISTS enrollments_section_id_fkey;
ALTER TABLE enrollments DROP CONSTRAINT IF EXISTS enrollments_term_id_fkey;
ALTER TABLE course_prerequisites DROP CONSTRAINT IF EXISTS course_prerequisites_course_id_fkey;
ALTER TABLE course_prerequisites DROP CONSTRAINT IF EXISTS course_prerequisites_prerequisite_course_id_fkey;

ALTER TABLE majors
  ADD CONSTRAINT majors_department_id_fkey
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE students
  ADD CONSTRAINT students_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT students_major_id_fkey
  FOREIGN KEY (major_id) REFERENCES majors(id) ON DELETE RESTRICT;

ALTER TABLE instructors
  ADD CONSTRAINT instructors_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT instructors_department_id_fkey
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE courses
  ADD CONSTRAINT courses_department_id_fkey
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE sections
  ADD CONSTRAINT sections_course_id_fkey
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  ADD CONSTRAINT sections_department_id_fkey
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  ADD CONSTRAINT sections_term_id_fkey
  FOREIGN KEY (term_id) REFERENCES terms(id) ON DELETE RESTRICT,
  ADD CONSTRAINT sections_instructor_id_fkey
  FOREIGN KEY (instructor_id) REFERENCES instructors(id) ON DELETE RESTRICT;

ALTER TABLE enrollments
  ADD CONSTRAINT enrollments_student_id_fkey
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
  ADD CONSTRAINT enrollments_section_id_fkey
  FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE RESTRICT,
  ADD CONSTRAINT enrollments_term_id_fkey
  FOREIGN KEY (term_id) REFERENCES terms(id) ON DELETE RESTRICT;

ALTER TABLE course_prerequisites
  ADD CONSTRAINT course_prerequisites_course_id_fkey
  FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE RESTRICT,
  ADD CONSTRAINT course_prerequisites_prerequisite_course_id_fkey
  FOREIGN KEY (prerequisite_course_id) REFERENCES courses(id) ON DELETE RESTRICT;

COMMIT;
