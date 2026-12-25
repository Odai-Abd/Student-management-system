WITH
inserted_users AS (
    INSERT INTO users (full_name, email, password_hash, role, phone, address, status)
    VALUES
        ('Lina Haddad', 'lina.haddad@university.edu', crypt('Admin123!', gen_salt('bf', 10)), 'admin', '+962790001000', 'Amman, Jordan', 'active'),
        ('Rami Registrar', 'registrar@university.edu', crypt('Registrar123!', gen_salt('bf', 10)), 'registrar', '+962790001050', 'Amman, Jordan', 'active'),
        ('Omar Khalil', 'omar.khalil@university.edu', crypt('Instructor123!', gen_salt('bf', 10)), 'instructor', '+962790001101', 'Amman, Jordan', 'active'),
        ('Maya Saleh', 'maya.saleh@university.edu', crypt('Instructor123!', gen_salt('bf', 10)), 'instructor', '+962790001102', 'Irbid, Jordan', 'active'),
        ('Yazan Nasser', 'yazan.nasser@university.edu', crypt('Student123!', gen_salt('bf', 10)), 'student', '+962790002001', 'Amman, Jordan', 'active'),
        ('Sara Ahmad', 'sara.ahmad@university.edu', crypt('Student123!', gen_salt('bf', 10)), 'student', '+962790002002', 'Zarqa, Jordan', 'active'),
        ('Khaled Mansour', 'khaled.mansour@university.edu', crypt('Student123!', gen_salt('bf', 10)), 'student', '+962790002003', 'Aqaba, Jordan', 'active')
    RETURNING id, email
),
inserted_departments AS (
    INSERT INTO departments (name, code)
    VALUES
        ('Computer Science', 'CS'),
        ('Engineering', 'ENG')
    RETURNING id, name, code
),
inserted_majors AS (
    INSERT INTO majors (department_id, name, code, total_credits_required)
    SELECT d.id, m.name, m.code, m.credits
    FROM inserted_departments d
    JOIN (VALUES
        ('CS', 'Computer Science', 'CS-BS', 132),
        ('ENG', 'Software Engineering', 'SE-BS', 128)
    ) AS m(department_code, name, code, credits)
      ON d.code = m.department_code
    RETURNING id, name, code
),
inserted_terms AS (
    INSERT INTO terms (name, start_date, end_date, is_active)
    VALUES
        ('Fall 2025', DATE '2025-09-07', DATE '2026-01-15', FALSE),
        ('Spring 2026', DATE '2026-02-01', DATE '2026-06-20', TRUE)
    RETURNING id, name, is_active
),
inserted_students AS (
    INSERT INTO students (user_id, student_number, major_id, enrollment_year, current_gpa, academic_status)
    SELECT u.id, s.student_number, m.id, s.enrollment_year, s.gpa, 'active'
    FROM inserted_users u
    JOIN (VALUES
        ('yazan.nasser@university.edu', 'STU-2024-001', 'CS-BS', 2024, 3.30),
        ('sara.ahmad@university.edu', 'STU-2024-002', 'CS-BS', 2024, 3.10),
        ('khaled.mansour@university.edu', 'STU-2025-003', 'SE-BS', 2025, 2.75)
    ) AS s(email, student_number, major_code, enrollment_year, gpa)
      ON u.email = s.email
    JOIN inserted_majors m ON m.code = s.major_code
    RETURNING id, user_id, student_number
),
inserted_instructors AS (
    INSERT INTO instructors (user_id, employee_number, department_id, title)
    SELECT u.id, i.employee_number, d.id, i.title
    FROM inserted_users u
    JOIN (VALUES
        ('omar.khalil@university.edu', 'EMP-CS-001', 'CS', 'Assistant Professor'),
        ('maya.saleh@university.edu', 'EMP-CS-002', 'ENG', 'Lecturer')
    ) AS i(email, employee_number, department_code, title)
      ON u.email = i.email
    JOIN inserted_departments d ON d.code = i.department_code
    RETURNING id, employee_number
),
inserted_courses AS (
    INSERT INTO courses (department_id, code, name, credits, description)
    SELECT d.id, c.code, c.name, c.credits, c.description
    FROM inserted_departments d
    JOIN (VALUES
        ('CS', 'CS101', 'Introduction to Programming', 3, 'Programming fundamentals using modern problem-solving techniques'),
        ('CS', 'CS201', 'Data Structures', 3, 'Linear and nonlinear data structures and algorithm analysis'),
        ('CS', 'CS301', 'Algorithms', 3, 'Design and complexity analysis of algorithms'),
        ('CS', 'DB201', 'Database Systems', 3, 'Relational modeling, SQL, transactions, and database design'),
        ('ENG', 'SE201', 'Software Engineering', 3, 'Software requirements, architecture, testing, and delivery'),
        ('CS', 'AI201', 'Introduction to Artificial Intelligence', 3, 'Search, knowledge representation, and machine learning basics')
    ) AS c(department_code, code, name, credits, description)
      ON d.code = c.department_code
    RETURNING id, code, name
),
inserted_prerequisites AS (
    INSERT INTO course_prerequisites (course_id, prerequisite_course_id)
    SELECT course.id, prerequisite.id
    FROM (VALUES
        ('CS201', 'CS101'),
        ('CS301', 'CS201'),
        ('DB201', 'CS201'),
        ('SE201', 'CS101'),
        ('AI201', 'CS201'),
        ('AI201', 'DB201')
    ) AS p(course_code, prerequisite_code)
    JOIN inserted_courses course ON course.code = p.course_code
    JOIN inserted_courses prerequisite ON prerequisite.code = p.prerequisite_code
    RETURNING course_id, prerequisite_course_id
),
inserted_sections AS (
    INSERT INTO sections (course_id, department_id, term_id, instructor_id, section_number, days, start_time, end_time, room, capacity)
    SELECT c.id, c.department_id, t.id, i.id, s.section_number, s.days, s.start_time, s.end_time, s.room, s.capacity
    FROM (VALUES
        ('CS101', 'Fall 2025', 'EMP-CS-001', 'SEC-101', 'Sun Tue Thu', TIME '09:00', TIME '09:50', 'CS-101', 35),
        ('CS201', 'Fall 2025', 'EMP-CS-001', 'SEC-201', 'Mon Wed', TIME '10:00', TIME '11:15', 'CS-202', 30),
        ('CS301', 'Fall 2025', 'EMP-CS-002', 'SEC-301', 'Sun Tue', TIME '11:30', TIME '12:45', 'ENG-301', 28),
        ('DB201', 'Spring 2026', 'EMP-CS-001', 'SEC-202', 'Mon Wed', TIME '13:00', TIME '14:15', 'CS-203', 32),
        ('SE201', 'Spring 2026', 'EMP-CS-002', 'SEC-210', 'Sun Tue Thu', TIME '08:30', TIME '09:20', 'ENG-205', 30),
        ('AI201', 'Spring 2026', 'EMP-CS-001', 'SEC-220', 'Mon Wed', TIME '14:30', TIME '15:45', 'CS-204', 25)
    ) AS s(course_code, term_name, employee_number, section_number, days, start_time, end_time, room, capacity)
    JOIN inserted_courses c ON c.code = s.course_code
    JOIN inserted_terms t ON t.name = s.term_name
    JOIN inserted_instructors i ON i.employee_number = s.employee_number
    RETURNING id, course_id, term_id, section_number
),
inserted_enrollments AS (
    INSERT INTO enrollments (student_id, section_id, term_id, status)
    SELECT st.id, sec.id, sec.term_id, e.status
    FROM (VALUES
        ('STU-2024-001', 'SEC-101', 'completed'),
        ('STU-2024-001', 'SEC-201', 'completed'),
        ('STU-2024-002', 'SEC-301', 'completed'),
        ('STU-2024-002', 'SEC-202', 'completed'),
        ('STU-2025-003', 'SEC-210', 'enrolled'),
        ('STU-2025-003', 'SEC-220', 'enrolled')
    ) AS e(student_number, section_number, status)
    JOIN inserted_students st ON st.student_number = e.student_number
    JOIN inserted_sections sec ON sec.section_number = e.section_number
    RETURNING id, student_id, section_id, status
),
inserted_grades AS (
    INSERT INTO grades (enrollment_id, midterm, final, total, letter_grade, grade_points, status, updated_by)
    SELECT e.id, g.midterm, g.final, g.midterm + g.final, g.letter_grade, g.grade_points, g.status,
           admin.id
    FROM inserted_enrollments e
    JOIN inserted_sections sec ON sec.id = e.section_id
    JOIN inserted_courses course ON course.id = sec.course_id
    JOIN (VALUES
        ('CS101', 36, 52, 'A', 4.00, 'pass'),
        ('CS201', 31, 48, 'B', 3.00, 'pass'),
        ('CS301', 24, 45, 'C', 2.30, 'pass'),
        ('DB201', 18, 29, 'D', 1.00, 'fail')
    ) AS g(course_code, midterm, final, letter_grade, grade_points, status)
      ON course.code = g.course_code
    JOIN inserted_users admin ON admin.email = 'lina.haddad@university.edu'
    WHERE e.status = 'completed'
    RETURNING id, enrollment_id
)
SELECT
    (SELECT COUNT(*) FROM inserted_users) AS users,
    (SELECT COUNT(*) FROM inserted_departments) AS departments,
    (SELECT COUNT(*) FROM inserted_majors) AS majors,
    (SELECT COUNT(*) FROM inserted_terms) AS terms,
    (SELECT COUNT(*) FROM inserted_courses) AS courses,
    (SELECT COUNT(*) FROM inserted_prerequisites) AS prerequisites,
    (SELECT COUNT(*) FROM inserted_sections) AS sections,
    (SELECT COUNT(*) FROM inserted_enrollments) AS enrollments,
    (SELECT COUNT(*) FROM inserted_grades) AS grades;
