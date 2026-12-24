const express = require("express");
const bcryptjs = require("bcryptjs");
const { pool } = require("../config/db");
const {
  authenticate,
  requireRole,
  validateUserInput,
  validateGrade,
  validateCredits
} = require("../middleware/middleware");

const router = express.Router();
const adminOnly = [authenticate, requireRole("admin")];

router.get("/profile", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, email, phone, address, status, role, created_at
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    return result.rows.length
      ? res.json(result.rows[0])
      : res.status(404).json({ message: "Admin not found" });
  } catch (error) {
    return res.status(500).json({ message: "Error fetching admin profile" });
  }
});

router.put("/profile", ...adminOnly, validateUserInput, async (req, res) => {
  const { full_name, email, phone, address } = req.body;
  try {
    await pool.query(
      `UPDATE users
       SET full_name = $1, email = $2, phone = $3, address = $4
       WHERE id = $5`,
      [full_name, email, phone, address, req.user.id]
    );
    return res.json({ message: "تم تحديث البيانات بنجاح" });
  } catch (error) {
    return res.status(500).json({ message: "Error updating admin profile" });
  }
});

router.post("/add-admin", ...adminOnly, validateUserInput, async (req, res) => {
  const { full_name, email, password, phone, address } = req.body;
  if (!password) {
    return res.status(400).json({ message: "Please provide all required fields" });
  }

  try {
    const passwordHash = await bcryptjs.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone, address)
       VALUES ($1, $2, $3, 'admin', $4, $5)
       RETURNING id`,
      [full_name, email, passwordHash, phone, address]
    );
    return res.status(201).json({
      message: "Admin added successfully",
      id: result.rows[0].id
    });
  } catch (error) {
    return res.status(500).json({ message: "Error adding admin to database" });
  }
});

router.delete("/profile/:id", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM users WHERE id = $1 AND role = 'admin'",
      [req.params.id]
    );
    return result.rowCount
      ? res.status(200).json({ message: "deleted admin successfully" })
      : res.status(404).json({ message: "Admin not found" });
  } catch (error) {
    return res.status(500).json({ message: "Error deleting admin" });
  }
});

router.post("/add-student", ...adminOnly, validateUserInput, async (req, res) => {
  const { full_name, email, password, phone, address, status } = req.body;
  if (!password) {
    return res.status(400).json({ message: "Please provide all required fields" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = await bcryptjs.hash(password, 10);
    const majorResult = await client.query(
      "SELECT id FROM majors ORDER BY code LIMIT 1"
    );
    if (majorResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "A major must exist before adding a student" });
    }

    const userResult = await client.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone, address, status)
       VALUES ($1, $2, $3, 'student', $4, $5, $6)
       RETURNING id`,
      [full_name, email, passwordHash, phone, address, status === "نشط" ? "active" : "inactive"]
    );

    const countResult = await client.query("SELECT COUNT(*)::int AS count FROM students");
    const studentNumber = `STU-${new Date().getFullYear()}-${String(countResult.rows[0].count + 1).padStart(3, "0")}`;
    const studentResult = await client.query(
      `INSERT INTO students
       (user_id, student_number, major_id, enrollment_year, current_gpa, academic_status)
       VALUES ($1, $2, $3, $4, 0.00, 'active')
       RETURNING id`,
      [userResult.rows[0].id, studentNumber, majorResult.rows[0].id, new Date().getFullYear()]
    );

    await client.query("COMMIT");
    return res.status(201).json({
      message: "تم اضافة الطالب بنجاح",
      studentId: studentResult.rows[0].id
    });
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(500).json({ message: "خطا في اضافة الطالب" });
  } finally {
    client.release();
  }
});

router.get("/students", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.id, u.full_name, u.email, u.phone, u.address, u.status,
              s.student_number, s.enrollment_year, s.current_gpa, s.academic_status,
              m.name AS major_name
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN majors m ON m.id = s.major_id
       ORDER BY u.full_name`
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Error fetching students" });
  }
});

router.put("/student/:id", ...adminOnly, validateUserInput, async (req, res) => {
  const { full_name, email, phone, address, status } = req.body;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const studentResult = await client.query(
      "SELECT user_id FROM students WHERE id = $1",
      [req.params.id]
    );
    if (studentResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Student not found" });
    }
    await client.query(
      `UPDATE users
       SET full_name = $1, email = $2, phone = $3, address = $4, status = $5
       WHERE id = $6`,
      [
        full_name,
        email,
        phone,
        address,
        status === "نشط" || status === "active" ? "active" : "inactive",
        studentResult.rows[0].user_id
      ]
    );
    await client.query("COMMIT");
    return res.json({ message: "تم تحديث البيانات بنجاح" });
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(500).json({ message: "خطا في تحديث البيانات" });
  } finally {
    client.release();
  }
});

router.delete("/student/:id", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM users u
       USING students s
       WHERE s.user_id = u.id AND s.id = $1`,
      [req.params.id]
    );
    return result.rowCount
      ? res.json({ message: "Deleted student successfully" })
      : res.status(404).json({ message: "Student not found" });
  } catch (error) {
    return res.status(500).json({ message: "Error deleting student" });
  }
});

router.post("/course", ...adminOnly, validateCredits, async (req, res) => {
  const { name, department, credits, code, description } = req.body;
  if (!name || !department || !credits) {
    return res.status(400).json({ message: "Please enter all fields." });
  }
  try {
    const departmentResult = await pool.query(
      `SELECT id FROM departments
       WHERE name = $1 OR code = $1
       LIMIT 1`,
      [department]
    );
    if (departmentResult.rows.length === 0) {
      return res.status(400).json({ message: "Department not found" });
    }
    const courseCode = code || name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 20);
    await pool.query(
      `INSERT INTO courses (department_id, code, name, credits, description)
       VALUES ($1, $2, $3, $4, $5)`,
      [departmentResult.rows[0].id, courseCode, name, Number(credits), description || null]
    );
    return res.status(201).json({ message: "Added course successfully" });
  } catch (error) {
    return res.status(400).json({ message: "Can't add course" });
  }
});

router.post("/student-course", ...adminOnly, async (req, res) => {
  const { student_id, course_id } = req.body;
  try {
    const sectionResult = await pool.query(
      `SELECT sec.id, sec.term_id
       FROM sections sec
       JOIN courses c ON c.id = sec.course_id
       WHERE sec.course_id = $1
       ORDER BY sec.id
       LIMIT 1`,
      [course_id]
    );
    if (sectionResult.rows.length === 0) {
      return res.status(400).json({ message: "No section found for this course" });
    }
    await pool.query(
      `INSERT INTO enrollments (student_id, section_id, term_id, status)
       VALUES ($1, $2, $3, 'enrolled')`,
      [student_id, sectionResult.rows[0].id, sectionResult.rows[0].term_id]
    );
    return res.status(201).json({ message: "Course added successfully" });
  } catch (error) {
    return res.status(400).json({ message: "Course already added or invalid" });
  }
});

router.get("/student-course", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT e.id, u.full_name AS student_name, c.name AS course_name,
              s.id AS student_id, c.id AS course_id
       FROM enrollments e
       JOIN students s ON s.id = e.student_id
       JOIN users u ON u.id = s.user_id
       JOIN sections sec ON sec.id = e.section_id
       JOIN courses c ON c.id = sec.course_id`
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    return res.status(400).json({ message: "Error fetching student courses" });
  }
});

router.delete("/student-course/:student_id", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM enrollments WHERE student_id = $1",
      [req.params.student_id]
    );
    return result.rowCount
      ? res.status(200).json({ message: "Courses deleted successfully" })
      : res.status(400).json({ message: "No courses found for this student" });
  } catch (error) {
    return res.status(400).json({ message: "Error deleting courses" });
  }
});

router.get("/courses", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT c.id, c.code, c.name, c.credits, c.description,
              d.name AS department
       FROM courses c
       JOIN departments d ON d.id = c.department_id
       ORDER BY c.code`
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    return res.status(400).json({ message: "Error showing all courses" });
  }
});

router.put("/course/:id", ...adminOnly, validateCredits, async (req, res) => {
  const { name, department, credits, code, description } = req.body;
  try {
    const departmentResult = await pool.query(
      "SELECT id FROM departments WHERE name = $1 OR code = $1 LIMIT 1",
      [department]
    );
    if (departmentResult.rows.length === 0) {
      return res.status(400).json({ message: "Department not found" });
    }
    const result = await pool.query(
      `UPDATE courses
       SET code = COALESCE($1, code), name = $2, department_id = $3,
           credits = $4, description = $5
       WHERE id = $6`,
      [code || null, name, departmentResult.rows[0].id, Number(credits), description || null, req.params.id]
    );
    return result.rowCount
      ? res.status(200).json({ message: "Course updated successfully" })
      : res.status(404).json({ message: "Course not found" });
  } catch (error) {
    return res.status(400).json({ message: "Error updating course" });
  }
});

router.delete("/course/:id", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query("DELETE FROM courses WHERE id = $1", [req.params.id]);
    return result.rowCount
      ? res.status(200).json({ message: "Deleted course successfully" })
      : res.status(404).json({ message: "Course not found" });
  } catch (error) {
    return res.status(400).json({ message: "Error deleting course" });
  }
});

router.get("/grades", ...adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT g.id, s.id AS student_id, c.id AS course_id,
              u.full_name AS student_name, c.name AS course_name,
              g.midterm, g.final, g.total, g.status
       FROM grades g
       JOIN enrollments e ON e.id = g.enrollment_id
       JOIN students s ON s.id = e.student_id
       JOIN users u ON u.id = s.user_id
       JOIN sections sec ON sec.id = e.section_id
       JOIN courses c ON c.id = sec.course_id
       ORDER BY u.full_name, c.code`
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    return res.status(400).json({ message: "خطأ في جلب الدرجات" });
  }
});

router.post("/grade", ...adminOnly, validateGrade, async (req, res) => {
  const { student_id, course_id, midterm, final } = req.body;
  if (!student_id || !course_id || midterm === undefined || final === undefined) {
    return res.status(400).json({ message: "جميع البيانات مطلوبة" });
  }

  try {
    const enrollmentResult = await pool.query(
      `SELECT e.id
       FROM enrollments e
       JOIN sections sec ON sec.id = e.section_id
       WHERE e.student_id = $1 AND sec.course_id = $2
       LIMIT 1`,
      [student_id, course_id]
    );
    if (enrollmentResult.rows.length === 0) {
      return res.status(404).json({ message: "لم يتم العثور على تسجيل الطالب للمادة" });
    }

    const midtermValue = Number(midterm);
    const finalValue = Number(final);
    const total = midtermValue + finalValue;
    const status = total >= 50 ? "pass" : "fail";
    const letterGrade = total >= 90 ? "A" : total >= 80 ? "B" : total >= 70 ? "C" : total >= 60 ? "D" : "F";
    const gradePoints = total >= 90 ? 4 : total >= 80 ? 3 : total >= 70 ? 2 : total >= 60 ? 1 : 0;

    const result = await pool.query(
      `INSERT INTO grades
       (enrollment_id, midterm, final, total, letter_grade, grade_points, status, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (enrollment_id)
       DO UPDATE SET midterm = EXCLUDED.midterm, final = EXCLUDED.final,
                     total = EXCLUDED.total, letter_grade = EXCLUDED.letter_grade,
                     grade_points = EXCLUDED.grade_points, status = EXCLUDED.status,
                     updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING id`,
      [
        enrollmentResult.rows[0].id,
        midtermValue,
        finalValue,
        total,
        letterGrade,
        gradePoints,
        status,
        req.user.id
      ]
    );
    return res.status(201).json({ message: "تم إضافة الدرجة بنجاح", gradeId: result.rows[0].id });
  } catch (error) {
    return res.status(500).json({ message: "حدث خطأ أثناء إضافة الدرجة" });
  }
});

router.put("/grade/:id", ...adminOnly, validateGrade, async (req, res) => {
  const midterm = Number(req.body.midterm);
  const final = Number(req.body.final);
  if (!Number.isFinite(midterm) || !Number.isFinite(final)) {
    return res.status(400).json({ message: "الرجاء توفير درجات الامتحانات النصفي والنهائي" });
  }

  try {
    const total = midterm + final;
    const status = total >= 50 ? "pass" : "fail";
    const letterGrade = total >= 90 ? "A" : total >= 80 ? "B" : total >= 70 ? "C" : total >= 60 ? "D" : "F";
    const gradePoints = total >= 90 ? 4 : total >= 80 ? 3 : total >= 70 ? 2 : total >= 60 ? 1 : 0;
    const result = await pool.query(
      `UPDATE grades
       SET midterm = $1, final = $2, total = $3, letter_grade = $4,
           grade_points = $5, status = $6, updated_by = $7, updated_at = NOW()
       WHERE id = $8`,
      [midterm, final, total, letterGrade, gradePoints, status, req.user.id, req.params.id]
    );
    return result.rowCount
      ? res.status(200).json({ message: "تم تحديث الدرجة بنجاح" })
      : res.status(404).json({ message: "لم يتم العثور على الدرجة لتحديثها" });
  } catch (error) {
    return res.status(500).json({ message: "حدث خطأ أثناء تحديث الدرجة" });
  }
});

module.exports = router;
