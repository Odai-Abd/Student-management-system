const express = require("express");
const { pool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/middleware");

const router = express.Router();

const isValidSessionDate = (value) => {
  const match = typeof value === "string" && /^(\d{4})-\d{2}-\d{2}$/.exec(value);
  if (!match || Number(match[1]) === 0) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const getOwnedSection = async (sectionId, user) => {
  if (String(user.role).toLowerCase() === "admin") {
    const result = await pool.query("SELECT * FROM sections WHERE id = $1", [sectionId]);
    return result.rows[0] || null;
  }

  const result = await pool.query(
    `SELECT sec.*
     FROM sections sec
     JOIN instructors i ON i.id = sec.instructor_id
     JOIN users u ON u.id = i.user_id
     WHERE sec.id = $1 AND u.id = $2`,
    [sectionId, user.id]
  );
  return result.rows[0] || null;
};

router.get(
  "/sections/:sectionId/sessions",
  authenticate,
  requireRole("admin", "instructor"),
  async (req, res) => {
    const section = await getOwnedSection(req.params.sectionId, req.user);
    if (!section) {
      return res.status(403).json({ message: "Section is not assigned to this instructor" });
    }
    const result = await pool.query(
      `SELECT id, section_id, session_date, topic, created_by, created_at
       FROM attendance_sessions
       WHERE section_id = $1
       ORDER BY session_date DESC`,
      [req.params.sectionId]
    );
    return res.json(result.rows);
  }
);

router.get(
  "/sections/:sectionId/history",
  authenticate,
  requireRole("admin", "instructor"),
  async (req, res) => {
    try {
      const section = await getOwnedSection(req.params.sectionId, req.user);
      if (!section) {
        return res.status(403).json({ message: "Section is not assigned to this instructor" });
      }

      const result = await pool.query(
        `SELECT ar.id, ar.session_id, ar.student_id, ar.status, ar.note,
                ats.session_date, ats.topic, u.full_name, st.student_number
         FROM attendance_records ar
         JOIN attendance_sessions ats ON ats.id = ar.session_id
         JOIN students st ON st.id = ar.student_id
         JOIN users u ON u.id = st.user_id
         WHERE ats.section_id = $1
         ORDER BY ats.session_date DESC, u.full_name`,
        [req.params.sectionId]
      );
      return res.json(result.rows);
    } catch (error) {
      console.error("Unable to retrieve attendance history:", error);
      return res.status(500).json({ message: "تعذر تحميل سجل الحضور والغياب" });
    }
  }
);

router.post(
  "/sections/:sectionId/sessions",
  authenticate,
  requireRole("instructor", "admin"),
  async (req, res) => {
    const section = await getOwnedSection(req.params.sectionId, req.user);
    if (!section) {
      return res.status(403).json({ message: "Section is not assigned to this instructor" });
    }

    const sessionDate = req.body.session_date;
    if (!sessionDate) {
      return res.status(400).json({ message: "session_date is required" });
    }
    if (!isValidSessionDate(sessionDate)) {
      return res.status(400).json({ message: "session_date must be a valid YYYY-MM-DD date" });
    }

    try {
      const termResult = await pool.query(
        `SELECT TO_CHAR(t.start_date, 'YYYY-MM-DD') AS start_date,
                TO_CHAR(t.end_date, 'YYYY-MM-DD') AS end_date,
                TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD') AS today
         FROM sections sec
         LEFT JOIN terms t ON t.id = sec.term_id
         WHERE sec.id = $1`,
        [section.id]
      );
      if (!termResult.rows.length ||
          !termResult.rows[0].start_date ||
          !termResult.rows[0].end_date ||
          !termResult.rows[0].today) {
        return res.status(409).json({
          message: "لا يمكن إنشاء جلسة الحضور لأن نطاق تواريخ الفصل الدراسي غير متاح"
        });
      }

      const { start_date: startDate, end_date: endDate, today } = termResult.rows[0];
      if (sessionDate > today) {
        return res.status(400).json({ message: "لا يمكن إنشاء جلسة حضور بتاريخ مستقبلي" });
      }
      if (sessionDate < startDate || sessionDate > endDate) {
        return res.status(400).json({ message: "تاريخ جلسة الحضور خارج نطاق الفصل الدراسي" });
      }

      const result = await pool.query(
        `INSERT INTO attendance_sessions
         (section_id, session_date, topic, created_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (section_id, session_date)
         DO UPDATE SET topic = COALESCE(EXCLUDED.topic, attendance_sessions.topic)
         RETURNING *`,
        [req.params.sectionId, sessionDate, req.body.topic || null, req.user.id]
      );
      return res.status(201).json(result.rows[0]);
    } catch (error) {
      return res.status(400).json({ message: "Unable to create attendance session", error: error.detail });
    }
  }
);

router.get(
  "/sessions/:sessionId/records",
  authenticate,
  requireRole("admin", "instructor"),
  async (req, res) => {
    try {
      const sessionResult = await pool.query(
        `SELECT s.* FROM attendance_sessions s WHERE s.id = $1`,
        [req.params.sessionId]
      );
      if (!sessionResult.rows.length) {
        return res.status(404).json({ message: "Attendance session not found" });
      }

      const section = await getOwnedSection(sessionResult.rows[0].section_id, req.user);
      if (!section) {
        return res.status(403).json({ message: "Section is not assigned to this instructor" });
      }

      const result = await pool.query(
        `SELECT ar.id, ar.session_id, ar.student_id, ar.status, ar.note,
                ar.updated_by, ar.updated_at, u.full_name, u.email,
                st.student_number
         FROM attendance_records ar
         JOIN students st ON st.id = ar.student_id
         JOIN users u ON u.id = st.user_id
         WHERE ar.session_id = $1
         ORDER BY u.full_name`,
        [req.params.sessionId]
      );
      return res.json(result.rows);
    } catch (error) {
      return res.status(500).json({ message: "Unable to retrieve attendance records" });
    }
  }
);

router.post(
  "/sessions/:sessionId/records",
  authenticate,
  requireRole("instructor", "admin"),
  async (req, res) => {
    const records = req.body.records;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ message: "records must be a non-empty array" });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const sessionResult = await client.query(
        `SELECT * FROM attendance_sessions WHERE id = $1`,
        [req.params.sessionId]
      );
      if (!sessionResult.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "Attendance session not found" });
      }

      const session = sessionResult.rows[0];
      const section = await getOwnedSection(session.section_id, req.user);
      if (!section) {
        await client.query("ROLLBACK");
        return res.status(403).json({ message: "Section is not assigned to this instructor" });
      }

      const saved = [];
      for (const record of records) {
        const status = String(record.status || "").toLowerCase();
        if (!["present", "absent", "excused"].includes(status)) {
          await client.query("ROLLBACK");
          return res.status(400).json({ message: "Invalid attendance status" });
        }

        const enrollment = await client.query(
          `SELECT id FROM enrollments
           WHERE section_id = $1
             AND student_id = $2
             AND status = 'enrolled'
             AND is_active = true
             AND deleted_at IS NULL`,
          [session.section_id, record.student_id]
        );
        if (!enrollment.rows.length) {
          await client.query("ROLLBACK");
          return res.status(403).json({ message: "Student is not enrolled in this section" });
        }

        const result = await client.query(
          `INSERT INTO attendance_records
           (session_id, student_id, status, note, updated_by)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (session_id, student_id)
           DO UPDATE SET status = EXCLUDED.status,
                         note = EXCLUDED.note,
                         updated_by = EXCLUDED.updated_by,
                         updated_at = NOW()
           RETURNING *`,
          [session.id, record.student_id, status, record.note || record.notes || null, req.user.id]
        );
        saved.push(result.rows[0]);
      }

      await client.query("COMMIT");
      return res.status(200).json(saved);
    } catch (error) {
      await client.query("ROLLBACK");
      return res.status(500).json({ message: "Unable to save attendance records" });
    } finally {
      client.release();
    }
  }
);

router.put(
  "/records/:recordId",
  authenticate,
  requireRole("admin", "instructor"),
  async (req, res) => {
    const status = String(req.body.status || "").toLowerCase();
    if (!["present", "absent", "excused"].includes(status)) {
      return res.status(400).json({ message: "حالة الحضور المحددة غير صالحة" });
    }

    try {
      const recordResult = await pool.query(
        `SELECT ar.id, ats.section_id
         FROM attendance_records ar
         JOIN attendance_sessions ats ON ats.id = ar.session_id
         WHERE ar.id = $1`,
        [req.params.recordId]
      );
      if (!recordResult.rows.length) {
        return res.status(404).json({ message: "سجل الحضور غير موجود" });
      }
      const section = await getOwnedSection(recordResult.rows[0].section_id, req.user);
      if (!section) {
        return res.status(403).json({ message: "لا تملك صلاحية تعديل هذا السجل" });
      }

      const updated = await pool.query(
        `UPDATE attendance_records
         SET status = $1, note = $2, updated_by = $3, updated_at = NOW()
         WHERE id = $4
         RETURNING id, session_id, student_id, status, note, updated_at`,
        [status, req.body.note || req.body.notes || null, req.user.id, req.params.recordId]
      );
      return res.json(updated.rows[0]);
    } catch (error) {
      console.error("Unable to update attendance record:", error);
      return res.status(500).json({ message: "تعذر تعديل سجل الحضور" });
    }
  }
);

router.delete(
  "/records/:recordId",
  authenticate,
  requireRole("admin", "instructor"),
  async (req, res) => {
    try {
      const recordResult = await pool.query(
        `SELECT ar.id, ats.section_id
         FROM attendance_records ar
         JOIN attendance_sessions ats ON ats.id = ar.session_id
         WHERE ar.id = $1`,
        [req.params.recordId]
      );
      if (!recordResult.rows.length) {
        return res.status(404).json({ message: "سجل الحضور غير موجود" });
      }
      const section = await getOwnedSection(recordResult.rows[0].section_id, req.user);
      if (!section) {
        return res.status(403).json({ message: "لا تملك صلاحية حذف هذا السجل" });
      }

      await pool.query("DELETE FROM attendance_records WHERE id = $1", [req.params.recordId]);
      return res.json({ message: "تم حذف سجل الحضور" });
    } catch (error) {
      console.error("Unable to delete attendance record:", error);
      return res.status(500).json({ message: "تعذر حذف سجل الحضور" });
    }
  }
);

router.get(
  "/students/:studentId/summary",
  authenticate,
  requireRole("student", "instructor", "admin"),
  async (req, res) => {
    if (req.user.role === "student") {
      const own = await pool.query(
        "SELECT id FROM students WHERE user_id = $1",
        [req.user.id]
      );
      if (!own.rows.length || own.rows[0].id !== req.params.studentId) {
        return res.status(403).json({ message: "Cannot access another student's attendance" });
      }
    } else if (req.user.role === "instructor") {
      const ownership = await pool.query(
        `SELECT 1
         FROM enrollments e
         JOIN sections sec ON sec.id = e.section_id
         JOIN instructors i ON i.id = sec.instructor_id
         JOIN users u ON u.id = i.user_id
         WHERE e.student_id = $1 AND u.id = $2
         LIMIT 1`,
        [req.params.studentId, req.user.id]
      );
      if (!ownership.rows.length) {
        return res.status(403).json({ message: "Student is outside your assigned sections" });
      }
    }

    const result = await pool.query(
      `SELECT ar.status, COUNT(*)::int AS count
       FROM attendance_records ar
       JOIN attendance_sessions ats ON ats.id = ar.session_id
       WHERE ar.student_id = $1
       GROUP BY ar.status
       ORDER BY ar.status`,
      [req.params.studentId]
    );

    const sessions = await pool.query(
      `SELECT ats.session_date, ats.topic, ar.status, ar.note,
              c.code AS course_code, c.name AS course_name
       FROM attendance_records ar
       JOIN attendance_sessions ats ON ats.id = ar.session_id
       JOIN sections sec ON sec.id = ats.section_id
       JOIN courses c ON c.id = sec.course_id
       WHERE ar.student_id = $1
       ORDER BY ats.session_date DESC`,
      [req.params.studentId]
    );

    return res.json({ summary: result.rows, records: sessions.rows });
  }
);

router.patch(
  "/records/:recordId/excused",
  authenticate,
  requireRole("admin"),
  async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const oldResult = await client.query(
        "SELECT * FROM attendance_records WHERE id = $1",
        [req.params.recordId]
      );
      if (!oldResult.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "Attendance record not found" });
      }

      const oldRecord = oldResult.rows[0];
      const updated = await client.query(
        `UPDATE attendance_records
         SET status = 'excused', note = COALESCE($1, note),
             updated_by = $2, updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [req.body.note, req.user.id, req.params.recordId]
      );

      await client.query(
        `INSERT INTO audit_logs
         (actor_user_id, action, entity_type, entity_id, old_values, new_values)
         VALUES ($1, 'mark_attendance_excused', 'attendance_record', $2, $3::jsonb, $4::jsonb)`,
        [
          req.user.id,
          req.params.recordId,
          JSON.stringify(oldRecord),
          JSON.stringify(updated.rows[0])
        ]
      );

      await client.query("COMMIT");
      return res.json(updated.rows[0]);
    } catch (error) {
      await client.query("ROLLBACK");
      return res.status(500).json({ message: "Unable to update excused attendance" });
    } finally {
      client.release();
    }
  }
);

module.exports = router;
