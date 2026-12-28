const express = require("express");
const { pool } = require("../config/db");
const { authenticate, requireRole, validateGrade } = require("../middleware/middleware");
const { isGradeReadOnly } = require("../utils/gradeWorkflow");

const router = express.Router();
router.use(authenticate, requireRole("instructor", "admin"));

const calculateGrade = (midterm, final) => {
  const total = midterm + final;
  const letterGrade = total >= 90 ? "A" : total >= 80 ? "B" : total >= 70 ? "C" : total >= 60 ? "D" : "F";
  const gradePoints = total >= 90 ? 4 : total >= 80 ? 3 : total >= 70 ? 2 : total >= 60 ? 1 : 0;
  return { total, letter_grade: letterGrade, grade_points: gradePoints, status: total >= 50 ? "pass" : "fail" };
};

router.get("/sections", async (req, res) => {
  try {
    const query = `
      SELECT sec.id, sec.section_number, sec.days, sec.start_time, sec.end_time, sec.room,
             sec.capacity,
             (SELECT count(*)::int FROM enrollments e
              WHERE e.section_id = sec.id AND e.status = 'enrolled') AS enrolled_count,
             c.code AS course_code, c.name AS course_name, t.name AS term_name,
             i.id AS instructor_id
      FROM sections sec
      JOIN courses c ON c.id = sec.course_id
      JOIN terms t ON t.id = sec.term_id
      JOIN instructors i ON i.id = sec.instructor_id
      JOIN users u ON u.id = i.user_id
      WHERE u.id = $1 OR $2 = 'admin'
      ORDER BY t.start_date DESC, c.code, sec.section_number`;
    const result = await pool.query(query, [req.user.id, req.user.role]);
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Error fetching instructor sections" });
  }
});

router.get("/sections/:sectionId/students", async (req, res) => {
  try {
    const ownership = await pool.query(
      `SELECT sec.id
       FROM sections sec
       JOIN instructors i ON i.id = sec.instructor_id
       JOIN users u ON u.id = i.user_id
       WHERE sec.id = $1 AND (u.id = $2 OR $3 = 'admin')`,
      [req.params.sectionId, req.user.id, req.user.role]
    );
    if (!ownership.rows.length) return res.status(403).json({ message: "Section is not assigned to this instructor" });

    const result = await pool.query(
      `SELECT s.id AS student_id, s.student_number, u.full_name, u.email,
              m.name AS major_name,
              e.id AS enrollment_id, e.status,
              (SELECT count(*)::int
               FROM attendance_records ar
               JOIN attendance_sessions ats ON ats.id = ar.session_id
               WHERE ats.section_id = e.section_id
                 AND ar.student_id = s.id
                 AND ar.status IN ('absent', 'excused')) AS absences,
              g.id AS grade_id, g.midterm, g.final, g.total,
              g.letter_grade, g.grade_points, g.status AS grade_status
       FROM enrollments e
       JOIN students s ON s.id = e.student_id
       JOIN users u ON u.id = s.user_id
       JOIN majors m ON m.id = s.major_id
       LEFT JOIN grades g ON g.enrollment_id = e.id
       WHERE e.section_id = $1 AND e.status IN ('enrolled', 'completed')
       ORDER BY u.full_name`,
      [req.params.sectionId]
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Error fetching section students" });
  }
});

router.put("/grades/:gradeId", validateGrade, async (req, res) => {
  const midterm = Number(req.body.midterm);
  const final = Number(req.body.final);
  if (!Number.isFinite(midterm) || !Number.isFinite(final)) {
    return res.status(400).json({ message: "midterm and final are required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const gradeResult = await client.query(
      `SELECT g.*, sec.instructor_id, i.user_id AS instructor_user_id
       FROM grades g
       JOIN enrollments e ON e.id = g.enrollment_id
       JOIN sections sec ON sec.id = e.section_id
       LEFT JOIN instructors i ON i.id = sec.instructor_id
       WHERE g.id = $1 AND e.status IN ('enrolled', 'completed')`,
      [req.params.gradeId]
    );
    if (!gradeResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Grade not found" });
    }
    const oldGrade = gradeResult.rows[0];
    if (req.user.role !== "admin" && oldGrade.instructor_user_id !== req.user.id) {
      await client.query("ROLLBACK");
      return res.status(403).json({ message: "Grade is outside your assigned sections" });
    }
    if (isGradeReadOnly(oldGrade.workflow_status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Grade must be reopened by an administrator before editing" });
    }

    const grade = calculateGrade(midterm, final);
    const updated = await client.query(
      `UPDATE grades
       SET midterm = $1, final = $2, total = $3, letter_grade = $4,
           grade_points = $5, status = $6, workflow_status = 'submitted',
           updated_by = $7, updated_at = NOW()
       WHERE id = $8 AND workflow_status NOT IN ('locked', 'published')
       RETURNING *`,
      [midterm, final, grade.total, grade.letter_grade, grade.grade_points, grade.status, req.user.id, req.params.gradeId]
    );
    if (!updated.rows.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Grade must be reopened by an administrator before editing" });
    }

    await client.query(
      `INSERT INTO audit_logs
       (actor_user_id, action, entity_type, entity_id, old_values, new_values)
       VALUES ($1, 'update_grade', 'grade', $2, $3::jsonb, $4::jsonb)`,
      [
        req.user.id,
        req.params.gradeId,
        JSON.stringify({
          midterm: oldGrade.midterm,
          final: oldGrade.final,
          total: oldGrade.total,
          letter_grade: oldGrade.letter_grade,
          grade_points: oldGrade.grade_points,
          status: oldGrade.status
        }),
        JSON.stringify(updated.rows[0])
      ]
    );
    await client.query("COMMIT");
    return res.json(updated.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(500).json({ message: "Error updating grade" });
  } finally {
    client.release();
  }
});

router.put("/enrollments/:enrollmentId/grade", validateGrade, async (req, res) => {
  const midterm = Number(req.body.midterm);
  const final = Number(req.body.final);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ownership = await client.query(
      `SELECT e.id, g.id AS grade_id, g.midterm, g.final, g.total,
             g.letter_grade, g.grade_points, g.status, g.workflow_status
       FROM enrollments e
       JOIN sections sec ON sec.id = e.section_id
       LEFT JOIN instructors i ON i.id = sec.instructor_id
       LEFT JOIN users u ON u.id = i.user_id
       LEFT JOIN grades g ON g.enrollment_id = e.id
        WHERE e.id = $1
          AND e.status IN ('enrolled', 'completed')
          AND (u.id = $2 OR $3 = 'admin')`,
      [req.params.enrollmentId, req.user.id, req.user.role]
    );
    if (!ownership.rows.length) {
      await client.query("ROLLBACK");
      return res.status(403).json({ message: "Enrollment is outside your assigned sections" });
    }

    const old = ownership.rows[0];
    if (isGradeReadOnly(old.workflow_status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Grade must be reopened by an administrator before editing" });
    }
    const grade = calculateGrade(midterm, final);
    const updated = await client.query(
      `INSERT INTO grades
       (enrollment_id, midterm, final, total, letter_grade, grade_points, status, workflow_status, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'submitted', $8)
       ON CONFLICT (enrollment_id)
       DO UPDATE SET midterm = EXCLUDED.midterm, final = EXCLUDED.final,
                     total = EXCLUDED.total, letter_grade = EXCLUDED.letter_grade,
                     grade_points = EXCLUDED.grade_points, status = EXCLUDED.status,
                     workflow_status = 'submitted',
                     updated_by = EXCLUDED.updated_by, updated_at = NOW()
       WHERE grades.workflow_status NOT IN ('locked', 'published')
       RETURNING *`,
      [req.params.enrollmentId, midterm, final, grade.total, grade.letter_grade, grade.grade_points, grade.status, req.user.id]
    );
    if (!updated.rows.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Grade must be reopened by an administrator before editing" });
    }
    await client.query(
      `INSERT INTO audit_logs
       (actor_user_id, action, entity_type, entity_id, old_values, new_values)
       VALUES ($1, 'upsert_grade', 'grade', $2, $3::jsonb, $4::jsonb)`,
      [
        req.user.id,
        updated.rows[0].id,
        JSON.stringify({
          midterm: old.midterm,
          final: old.final,
          total: old.total,
          letter_grade: old.letter_grade,
          grade_points: old.grade_points,
          status: old.status
        }),
        JSON.stringify(updated.rows[0])
      ]
    );
    await client.query("COMMIT");
    return res.json(updated.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(500).json({ message: "Error recording grade" });
  } finally {
    client.release();
  }
});

module.exports = router;
