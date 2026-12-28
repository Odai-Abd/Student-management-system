-- OD-university sample data. Requires schema.sql and migrations 002-006.
-- Seed account password for all generated users: OD-University-Seed-ChangeMe-2027!
-- Password hashes use pgcrypto bcrypt (bf, cost 10), compatible with bcryptjs.
BEGIN;

DO $seed$
DECLARE
    d RECORD;
    m RECORD;
    c RECORD;
    v_term_id UUID;
    v_department_id UUID;
    v_major_id UUID;
    v_instructor_id UUID;
    v_user_id UUID;
    v_course_id UUID;
    v_prerequisite_id UUID;
    v_slot_index INTEGER;
    v_course_index INTEGER;
    v_instructor_number INTEGER;
    v_start_at TIME;
    v_end_at TIME;
    v_user_email TEXT;
    v_course_code TEXT;
    v_user_role TEXT;
BEGIN
    INSERT INTO terms (name, start_date, end_date, is_active)
    VALUES
        ('Fall 2025', DATE '2025-09-01', DATE '2026-01-15', FALSE),
        ('Spring 2026', DATE '2026-02-01', DATE '2026-06-15', FALSE),
        ('Second Semester 2026/2027', DATE '2027-01-17', DATE '2027-05-27', TRUE)
    ON CONFLICT DO NOTHING;

    -- If these named terms already exist from an earlier seed run, keep their
    -- dates and active flags aligned with the seed's stated academic periods.
    UPDATE terms SET start_date = DATE '2025-09-01', end_date = DATE '2026-01-15', is_active = FALSE
    WHERE name = 'Fall 2025';
    UPDATE terms SET start_date = DATE '2026-02-01', end_date = DATE '2026-06-15', is_active = FALSE
    WHERE name = 'Spring 2026';
    UPDATE terms
    SET start_date = DATE '2027-01-17', end_date = DATE '2027-05-27', is_active = TRUE
    WHERE name = 'Second Semester 2026/2027';

    FOR d IN
        SELECT v.code, v.name
        FROM (VALUES
            ('IT',  'Information Technology'),
            ('ENG', 'Engineering'),
            ('SCI', 'Natural Sciences'),
            ('BUS', 'Business Administration'),
            ('ART', 'Arts and Media'),
            ('MED', 'Health and Medicine'),
            ('LAW', 'Law and Legal Studies'),
            ('EDU', 'Education'),
            ('ARC', 'Architecture and Planning'),
            ('AGR', 'Agriculture and Food Sciences')
        ) AS v(code, name)
    LOOP
        INSERT INTO departments (name, code)
        VALUES (d.name, d.code)
        ON CONFLICT DO NOTHING;

        SELECT id INTO v_department_id FROM departments WHERE code = d.code;
        IF v_department_id IS NULL THEN
            RAISE EXCEPTION 'Cannot resolve seeded department code %', d.code;
        END IF;

        FOR m IN
            SELECT v.major_number, v.major_name, v.major_code
            FROM (VALUES
                ('IT',  1, 'Computer Science',              'IT-CS'),
                ('IT',  2, 'Cybersecurity',                 'IT-CY'),
                ('IT',  3, 'Software Engineering',          'IT-SE'),
                ('IT',  4, 'Information Systems',           'IT-IS'),
                ('ENG', 1, 'Civil Engineering',             'ENG-CE'),
                ('ENG', 2, 'Electrical Engineering',        'ENG-EE'),
                ('ENG', 3, 'Mechanical Engineering',        'ENG-ME'),
                ('ENG', 4, 'Industrial Engineering',        'ENG-IE'),
                ('SCI', 1, 'Biology',                       'SCI-BI'),
                ('SCI', 2, 'Chemistry',                     'SCI-CH'),
                ('SCI', 3, 'Mathematics',                   'SCI-MA'),
                ('SCI', 4, 'Physics',                       'SCI-PH'),
                ('BUS', 1, 'Accounting',                    'BUS-AC'),
                ('BUS', 2, 'Finance',                       'BUS-FI'),
                ('BUS', 3, 'Marketing',                     'BUS-MK'),
                ('BUS', 4, 'Management',                    'BUS-MG'),
                ('ART', 1, 'Graphic Design',                'ART-GD'),
                ('ART', 2, 'Fine Arts',                     'ART-FA'),
                ('ART', 3, 'Music',                         'ART-MU'),
                ('ART', 4, 'Film and Media Production',     'ART-FM'),
                ('MED', 1, 'Medicine',                      'MED-MD'),
                ('MED', 2, 'Nursing',                       'MED-NU'),
                ('MED', 3, 'Pharmacy',                      'MED-PA'),
                ('MED', 4, 'Public Health',                 'MED-PH'),
                ('LAW', 1, 'Law',                           'LAW-LW'),
                ('LAW', 2, 'Criminal Justice',              'LAW-CJ'),
                ('LAW', 3, 'International Law',             'LAW-IL'),
                ('LAW', 4, 'Legal Studies',                 'LAW-LS'),
                ('EDU', 1, 'Elementary Education',          'EDU-EL'),
                ('EDU', 2, 'Secondary Education',           'EDU-SE'),
                ('EDU', 3, 'Special Education',             'EDU-SP'),
                ('EDU', 4, 'Educational Leadership',        'EDU-LE'),
                ('ARC', 1, 'Architecture',                  'ARC-AR'),
                ('ARC', 2, 'Interior Architecture',         'ARC-IN'),
                ('ARC', 3, 'Urban Planning',                'ARC-UP'),
                ('ARC', 4, 'Landscape Architecture',        'ARC-LA'),
                ('AGR', 1, 'Agronomy',                      'AGR-AG'),
                ('AGR', 2, 'Animal Science',                'AGR-AN'),
                ('AGR', 3, 'Horticulture',                  'AGR-HO'),
                ('AGR', 4, 'Agricultural Economics',        'AGR-AE')
            ) AS v(department_code, major_number, major_name, major_code)
            WHERE v.department_code = d.code
            ORDER BY v.major_number
        LOOP
            INSERT INTO majors (department_id, name, code, total_credits_required)
            VALUES (v_department_id, m.major_name, m.major_code, 120)
            ON CONFLICT DO NOTHING;

            SELECT id INTO v_major_id FROM majors WHERE code = m.major_code;
            IF v_major_id IS NULL THEN
                RAISE EXCEPTION 'Cannot resolve seeded major code %', m.major_code;
            END IF;
            IF NOT EXISTS (
                SELECT 1 FROM majors ma
                WHERE ma.id = v_major_id AND ma.department_id = v_department_id
            ) THEN
                RAISE EXCEPTION 'Seeded major % is linked to a different department', m.major_code;
            END IF;

            FOR c IN
                SELECT v.course_number, v.course_title, v.credits
                FROM (VALUES
                    (1, 'Foundations', 3),
                    (2, 'Theory and Methods', 3),
                    (3, 'Applied Practice', 3),
                    (4, 'Integrative Capstone', 4)
                ) AS v(course_number, course_title, credits)
            LOOP
                v_course_code := m.major_code || '-C' || LPAD(c.course_number::TEXT, 2, '0');
                INSERT INTO courses (department_id, code, name, credits, description)
                VALUES (
                    v_department_id,
                    v_course_code,
                    m.major_name || ': ' || c.course_title,
                    c.credits,
                    c.course_title || ' in ' || m.major_name
                )
                ON CONFLICT DO NOTHING;

                SELECT id INTO v_course_id FROM courses WHERE code = v_course_code;
                IF v_course_id IS NULL THEN
                    RAISE EXCEPTION 'Cannot resolve seeded course code %', v_course_code;
                END IF;
                IF NOT EXISTS (
                    SELECT 1 FROM courses co
                    WHERE co.id = v_course_id AND co.department_id = v_department_id
                ) THEN
                    RAISE EXCEPTION 'Seeded course % is linked to a different department', v_course_code;
                END IF;

                IF c.course_number > 1 THEN
                    SELECT id INTO v_prerequisite_id
                    FROM courses
                    WHERE code = m.major_code || '-C' || LPAD((c.course_number - 1)::TEXT, 2, '0');

                    INSERT INTO course_prerequisites (course_id, prerequisite_course_id)
                    VALUES (v_course_id, v_prerequisite_id)
                    ON CONFLICT DO NOTHING;
                END IF;
            END LOOP;
        END LOOP;

        FOR v_instructor_number IN 1..3 LOOP
            v_user_email := FORMAT('seed.instructor.%s.%s@od-university.example', LOWER(d.code), v_instructor_number);
            INSERT INTO users (full_name, email, password_hash, role, status)
            VALUES (
                d.name || ' Instructor ' || v_instructor_number,
                v_user_email,
                crypt('OD-University-Seed-ChangeMe-2027!', gen_salt('bf', 10)),
                'instructor',
                'active'
            )
            ON CONFLICT DO NOTHING;

            SELECT id, role INTO v_user_id, v_user_role
            FROM users WHERE email = v_user_email;
            IF v_user_id IS NULL OR v_user_role <> 'instructor' THEN
                RAISE EXCEPTION 'Seed instructor account % is missing or has a different role', v_user_email;
            END IF;

            INSERT INTO instructors (user_id, employee_number, department_id, title)
            VALUES (
                v_user_id,
                FORMAT('ODU-%s-I%s', d.code, LPAD(v_instructor_number::TEXT, 2, '0')),
                v_department_id,
                CASE v_instructor_number
                    WHEN 1 THEN 'Professor'
                    WHEN 2 THEN 'Associate Professor'
                    ELSE 'Assistant Professor'
                END
            )
            ON CONFLICT DO NOTHING;

            IF NOT EXISTS (
                SELECT 1 FROM instructors
                WHERE employee_number = FORMAT('ODU-%s-I%s', d.code, LPAD(v_instructor_number::TEXT, 2, '0'))
                  AND instructors.user_id = v_user_id
                  AND instructors.department_id = v_department_id
            ) THEN
                RAISE EXCEPTION 'Seed instructor % is not linked to the expected account and department', v_instructor_number;
            END IF;
        END LOOP;
    END LOOP;

    FOR m IN
        SELECT ma.id AS major_id, ma.code AS major_code, ma.name AS major_name,
               ma.department_id, ma.code || '-C01' AS first_course_code
        FROM majors ma
        WHERE ma.code IN (
            'IT-CS','IT-CY','IT-SE','IT-IS','ENG-CE','ENG-EE','ENG-ME','ENG-IE',
            'SCI-BI','SCI-CH','SCI-MA','SCI-PH','BUS-AC','BUS-FI','BUS-MK','BUS-MG',
            'ART-GD','ART-FA','ART-MU','ART-FM','MED-MD','MED-NU','MED-PA','MED-PH',
            'LAW-LW','LAW-CJ','LAW-IL','LAW-LS','EDU-EL','EDU-SE','EDU-SP','EDU-LE',
            'ARC-AR','ARC-IN','ARC-UP','ARC-LA','AGR-AG','AGR-AN','AGR-HO','AGR-AE'
        )
        ORDER BY ma.code
    LOOP
        FOR v_instructor_number IN 1..5 LOOP
            v_user_email := FORMAT(
                'seed.student.%s.%s@od-university.example',
                LOWER(m.major_code),
                LPAD(v_instructor_number::TEXT, 2, '0')
            );
            INSERT INTO users (full_name, email, password_hash, role, status)
            VALUES (
                m.major_name || ' Student ' || LPAD(v_instructor_number::TEXT, 2, '0'),
                v_user_email,
                crypt('OD-University-Seed-ChangeMe-2027!', gen_salt('bf', 10)),
                'student',
                'active'
            )
            ON CONFLICT DO NOTHING;

            SELECT id, role INTO v_user_id, v_user_role
            FROM users WHERE email = v_user_email;
            IF v_user_id IS NULL OR v_user_role <> 'student' THEN
                RAISE EXCEPTION 'Seed student account % is missing or has a different role', v_user_email;
            END IF;

            INSERT INTO students (
                user_id, student_number, major_id, enrollment_year, current_gpa, academic_status
            )
            VALUES (
                v_user_id,
                FORMAT('ODU-STU-%s-%s', m.major_code, LPAD(v_instructor_number::TEXT, 2, '0')),
                m.major_id,
                2026,
                0.00,
                'active'
            )
            ON CONFLICT DO NOTHING;

            IF NOT EXISTS (
                SELECT 1 FROM students
                WHERE students.student_number = FORMAT('ODU-STU-%s-%s', m.major_code, LPAD(v_instructor_number::TEXT, 2, '0'))
                  AND students.user_id = v_user_id
                  AND students.major_id = m.major_id
            ) THEN
                RAISE EXCEPTION 'Seed student % is not linked to the expected account and major', v_user_email;
            END IF;
        END LOOP;
    END LOOP;

    SELECT id INTO v_term_id
    FROM terms
    WHERE name = 'Second Semester 2026/2027';
    IF v_term_id IS NULL THEN
        RAISE EXCEPTION 'Cannot resolve active seed term';
    END IF;

    FOR d IN
        SELECT id, code FROM departments
        WHERE code IN ('IT','ENG','SCI','BUS','ART','MED','LAW','EDU','ARC','AGR')
    LOOP
        FOR m IN
            SELECT ma.id AS major_id, ma.code AS major_code
            FROM majors ma
            WHERE ma.department_id = d.id
              AND ma.code IN (
                  'IT-CS','IT-CY','IT-SE','IT-IS','ENG-CE','ENG-EE','ENG-ME','ENG-IE',
                  'SCI-BI','SCI-CH','SCI-MA','SCI-PH','BUS-AC','BUS-FI','BUS-MK','BUS-MG',
                  'ART-GD','ART-FA','ART-MU','ART-FM','MED-MD','MED-NU','MED-PA','MED-PH',
                  'LAW-LW','LAW-CJ','LAW-IL','LAW-LS','EDU-EL','EDU-SE','EDU-SP','EDU-LE',
                  'ARC-AR','ARC-IN','ARC-UP','ARC-LA','AGR-AG','AGR-AN','AGR-HO','AGR-AE'
              )
            ORDER BY ma.code
        LOOP
            FOR c IN
                SELECT id, code
                FROM courses
                WHERE department_id = d.id
                  AND code LIKE m.major_code || '-C%'
                ORDER BY code
            LOOP
                v_course_index :=
                    (SELECT COUNT(*)::INTEGER
                     FROM majors prior_major
                     WHERE prior_major.department_id = d.id
                       AND prior_major.code < m.major_code
                       AND prior_major.code IN (
                           'IT-CS','IT-CY','IT-SE','IT-IS','ENG-CE','ENG-EE','ENG-ME','ENG-IE',
                           'SCI-BI','SCI-CH','SCI-MA','SCI-PH','BUS-AC','BUS-FI','BUS-MK','BUS-MG',
                           'ART-GD','ART-FA','ART-MU','ART-FM','MED-MD','MED-NU','MED-PA','MED-PH',
                           'LAW-LW','LAW-CJ','LAW-IL','LAW-LS','EDU-EL','EDU-SE','EDU-SP','EDU-LE',
                           'ARC-AR','ARC-IN','ARC-UP','ARC-LA','AGR-AG','AGR-AN','AGR-HO','AGR-AE'
                       )) * 4
                    + RIGHT(c.code, 2)::INTEGER;

                v_instructor_number := ((v_course_index - 1) % 3) + 1;
                v_slot_index := (v_course_index - 1) / 3;
                v_start_at := TIME '08:00' + (v_slot_index % 3) * INTERVAL '2 hours';
                v_end_at := v_start_at + INTERVAL '75 minutes';

                SELECT id INTO v_instructor_id
                FROM instructors
                WHERE employee_number = FORMAT(
                    'ODU-%s-I%s', d.code, LPAD(v_instructor_number::TEXT, 2, '0')
                );
                IF v_instructor_id IS NULL THEN
                    RAISE EXCEPTION 'Cannot resolve instructor for department %', d.code;
                END IF;

                INSERT INTO sections (
                    course_id, department_id, term_id, instructor_id, section_number,
                    days, start_time, end_time, room, capacity
                )
                VALUES (
                    c.id,
                    d.id,
                    v_term_id,
                    v_instructor_id,
                    'ODU-01',
                    CASE WHEN v_slot_index < 3 THEN 'Sun Tue' ELSE 'Mon Wed' END,
                    v_start_at,
                    v_end_at,
                    FORMAT('%s-%s', d.code, LPAD((v_slot_index + 1)::TEXT, 2, '0')),
                    36
                )
                ON CONFLICT DO NOTHING;
            END LOOP;
        END LOOP;
    END LOOP;

    INSERT INTO enrollments (student_id, section_id, term_id, status)
    SELECT st.id, sec.id, sec.term_id, 'enrolled'
    FROM students st
    JOIN users u ON u.id = st.user_id
    JOIN majors ma ON ma.id = st.major_id
    JOIN courses co ON co.code = ma.code || '-C01'
    JOIN sections sec ON sec.course_id = co.id
                     AND sec.term_id = (SELECT id FROM terms WHERE name = 'Second Semester 2026/2027')
                     AND sec.section_number = 'ODU-01'
    WHERE u.email LIKE 'seed.student.%@od-university.example'
    ON CONFLICT DO NOTHING;

    INSERT INTO grades (
        enrollment_id, midterm, final, total, letter_grade, grade_points, status, workflow_status
    )
    SELECT e.id, 0.00, NULL, NULL, NULL, NULL, 'incomplete', 'draft'
    FROM enrollments e
    JOIN students st ON st.id = e.student_id
    JOIN users u ON u.id = st.user_id
    JOIN sections sec ON sec.id = e.section_id
    JOIN terms t ON t.id = sec.term_id
    WHERE u.email LIKE 'seed.student.%@od-university.example'
      AND t.name = 'Second Semester 2026/2027'
    ON CONFLICT DO NOTHING;

    INSERT INTO attendance_sessions (section_id, session_date, topic)
    SELECT sec.id, DATE '2027-02-01', 'Introduction and course orientation'
    FROM sections sec
    JOIN terms t ON t.id = sec.term_id
    WHERE t.name = 'Second Semester 2026/2027'
      AND sec.section_number = 'ODU-01'
      AND EXISTS (
          SELECT 1 FROM courses co
          WHERE co.id = sec.course_id
            AND co.code IN (
                SELECT ma.code || '-C' || LPAD(n::TEXT, 2, '0')
                FROM majors ma
                CROSS JOIN generate_series(1, 4) AS n
                WHERE ma.code IN (
                    'IT-CS','IT-CY','IT-SE','IT-IS','ENG-CE','ENG-EE','ENG-ME','ENG-IE',
                    'SCI-BI','SCI-CH','SCI-MA','SCI-PH','BUS-AC','BUS-FI','BUS-MK','BUS-MG',
                    'ART-GD','ART-FA','ART-MU','ART-FM','MED-MD','MED-NU','MED-PA','MED-PH',
                    'LAW-LW','LAW-CJ','LAW-IL','LAW-LS','EDU-EL','EDU-SE','EDU-SP','EDU-LE',
                    'ARC-AR','ARC-IN','ARC-UP','ARC-LA','AGR-AG','AGR-AN','AGR-HO','AGR-AE'
                )
            )
      )
    ON CONFLICT DO NOTHING;

    INSERT INTO attendance_records (session_id, student_id, status)
    SELECT ats.id,
           st.id,
           CASE MOD(RIGHT(st.student_number, 2)::INTEGER, 10)
               WHEN 0 THEN 'excused'
               WHEN 5 THEN 'absent'
               ELSE 'present'
           END
    FROM attendance_sessions ats
    JOIN sections sec ON sec.id = ats.section_id
    JOIN terms t ON t.id = sec.term_id
    JOIN enrollments e ON e.section_id = sec.id AND e.term_id = sec.term_id
    JOIN students st ON st.id = e.student_id
    JOIN users u ON u.id = st.user_id
    WHERE t.name = 'Second Semester 2026/2027'
      AND ats.session_date = DATE '2027-02-01'
      AND u.email LIKE 'seed.student.%@od-university.example'
    ON CONFLICT DO NOTHING;
END
$seed$;

COMMIT;

SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL SELECT 'terms', COUNT(*) FROM terms
UNION ALL SELECT 'departments', COUNT(*) FROM departments
UNION ALL SELECT 'majors', COUNT(*) FROM majors
UNION ALL SELECT 'courses', COUNT(*) FROM courses
UNION ALL SELECT 'course_prerequisites', COUNT(*) FROM course_prerequisites
UNION ALL SELECT 'instructors', COUNT(*) FROM instructors
UNION ALL SELECT 'students', COUNT(*) FROM students
UNION ALL SELECT 'sections', COUNT(*) FROM sections
UNION ALL SELECT 'enrollments', COUNT(*) FROM enrollments
UNION ALL SELECT 'grades', COUNT(*) FROM grades
UNION ALL SELECT 'attendance_sessions', COUNT(*) FROM attendance_sessions
UNION ALL SELECT 'attendance_records', COUNT(*) FROM attendance_records
ORDER BY table_name;