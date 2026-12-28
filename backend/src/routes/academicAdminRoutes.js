const express = require("express");
const { pool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/middleware");
const { formatDays } = require("../utils/scheduleDays");
const { findSectionScheduleConflict, validateSectionTimeRange } = require("../utils/scheduleRules");

const router = express.Router();
router.use(authenticate, requireRole("admin", "registrar"));

const crud = (table, fields, createFields) => {
  router.get(`/${table}`, async (req, res) => {
    try {
      const includeArchived = req.query.include_archived === "true";
      if (table === "sections") {
        const result = await pool.query(
          `SELECT sec.*,
                  COALESCE(ec.enrolled_count, 0) AS enrolled_count,
                  (COALESCE(ec.enrolled_count, 0)::text || ' / ' || sec.capacity::text ||
                   CASE WHEN COALESCE(ec.enrolled_count, 0) >= sec.capacity
                        THEN ' - مكتملة'
                        ELSE '' END) AS seats_display,
                  c.code AS course_code,
                  c.name AS course_name,
                  t.name AS term_name,
                  u.full_name AS instructor_name,
                  d.name AS department_name
           FROM sections sec
           LEFT JOIN courses c ON c.id = sec.course_id
           LEFT JOIN terms t ON t.id = sec.term_id
           LEFT JOIN instructors i ON i.id = sec.instructor_id
           LEFT JOIN users u ON u.id = i.user_id
           LEFT JOIN departments d ON d.id = sec.department_id
           LEFT JOIN LATERAL (
             SELECT COUNT(*)::int AS enrolled_count
             FROM enrollments e
             WHERE e.section_id = sec.id
               AND e.status = 'enrolled'
               AND e.is_active = true
               AND e.deleted_at IS NULL
           ) ec ON true
           ${includeArchived ? "" : "WHERE sec.is_active = true AND sec.deleted_at IS NULL"}
           ORDER BY t.start_date DESC, c.code, sec.section_number`
        );
        return res.json(result.rows.map(section => ({
          ...section,
          days: formatDays(section.days)
        })));
      }
      const whereClause = includeArchived
        ? ""
        : table === "terms"
          ? " WHERE deleted_at IS NULL"
          : " WHERE is_active = true AND deleted_at IS NULL";
      const result = await pool.query(`SELECT * FROM ${table}${whereClause} ORDER BY id`);
      return res.json(result.rows);
    } catch (error) {
      return res.status(500).json({ message: `Error fetching ${table}` });
    }
  });

  router.post(`/${table}`, async (req, res) => {
    if (table === "sections") {
      const {
        course_id,
        term_id,
        instructor_id,
        section_number,
        days,
        start_time,
        end_time,
        room,
        capacity
      } = req.body;

      if (!course_id) {
        return res.status(400).json({ message: "المادة مطلوبة لإنشاء الشعبة" });
      }
      if (!term_id) {
        return res.status(400).json({ message: "الفصل الدراسي مطلوب لإنشاء الشعبة" });
      }
      if (!section_number || !String(section_number).trim()) {
        return res.status(400).json({ message: "رقم الشعبة مطلوب" });
      }
      if (capacity === undefined || capacity === null || capacity === "" || Number(capacity) <= 0) {
        return res.status(400).json({ message: "سعة الشعبة يجب أن تكون رقماً أكبر من صفر" });
      }
      const timeError = validateSectionTimeRange({ start_time, end_time });
      if (timeError) {
        return res.status(400).json({ message: timeError });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const course = await client.query(
          `SELECT id, department_id
           FROM courses
           WHERE id = $1
             AND is_active = true
             AND deleted_at IS NULL`,
          [course_id]
        );
        if (!course.rows.length) {
          await client.query("ROLLBACK");
          return res.status(404).json({ message: "المادة المحددة غير موجودة أو مؤرشفة" });
        }

        const term = await client.query(
          `SELECT id
           FROM terms
           WHERE id = $1
             AND is_active = true
             AND deleted_at IS NULL
           FOR UPDATE`,
          [term_id]
        );
        if (!term.rows.length) {
          await client.query("ROLLBACK");
          return res.status(404).json({ message: "الفصل الدراسي المحدد غير موجود أو غير نشط" });
        }

        if (instructor_id) {
          const instructor = await client.query(
            `SELECT i.id
             FROM instructors i
             JOIN users u ON u.id = i.user_id
             WHERE i.id = $1
               AND i.department_id = $2
               AND i.is_active = true
               AND i.deleted_at IS NULL
               AND u.is_active = true
               AND u.deleted_at IS NULL`,
            [instructor_id, course.rows[0].department_id]
          );
          if (!instructor.rows.length) {
            await client.query("ROLLBACK");
            return res.status(400).json({ message: "المدرّس المحدد غير تابع لقسم المادة أو غير نشط" });
          }
        }

        const candidate = {
          course_id,
          term_id,
          instructor_id: instructor_id || null,
          section_number: String(section_number).trim(),
          days: days || null,
          start_time: start_time || null,
          end_time: end_time || null,
          room: room || null
        };
        const scheduleConflict = await findSectionScheduleConflict(client, candidate);
        if (scheduleConflict) {
          await client.query("ROLLBACK");
          return res.status(409).json({ message: scheduleConflict });
        }

        const result = await client.query(
          `INSERT INTO sections
           (course_id, department_id, term_id, instructor_id, section_number,
            days, start_time, end_time, room, capacity)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING *`,
          [
            course_id,
            course.rows[0].department_id,
            term_id,
            instructor_id || null,
            candidate.section_number,
            candidate.days,
            candidate.start_time,
            candidate.end_time,
            candidate.room,
            Number(capacity)
          ]
        );

        await client.query(
          `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
           VALUES ($1, 'create', 'sections', $2, $3::jsonb)`,
          [req.user.id, result.rows[0].id, JSON.stringify(result.rows[0])]
        );
        await client.query("COMMIT");
        return res.status(201).json(result.rows[0]);
      } catch (error) {
        await client.query("ROLLBACK");
        console.error("SECTION_CREATE_ERROR", {
          code: error.code,
          constraint: error.constraint,
          detail: error.detail
        });
        if (error.code === "23505") {
          return res.status(409).json({ message: "هذه الشعبة موجودة بالفعل لنفس المادة والفصل ورقم الشعبة" });
        }
        if (error.code === "23503") {
          return res.status(400).json({ message: "بيانات الشعبة غير متطابقة: تحقق من القسم والمادة والفصل والمدرّس" });
        }
        if (error.code === "23514") {
          return res.status(400).json({ message: "بيانات الشعبة غير صالحة: تحقق من السعة أو الوقت" });
        }
        return res.status(400).json({ message: "تعذر إنشاء الشعبة بسبب بيانات غير صالحة" });
      } finally {
        client.release();
      }
    }

    const columns = createFields(req.body);
    const columnNames = Object.keys(columns);
    const values = Object.values(columns);
    const placeholders = columnNames.map((_, index) => `$${index + 1}`).join(", ");
    try {
      const result = await pool.query(
        `INSERT INTO ${table} (${columnNames.join(", ")}) VALUES (${placeholders}) RETURNING *`,
        values
      );
      await pool.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
         VALUES ($1, 'create', $2, $3, $4::jsonb)`,
        [req.user.id, table, result.rows[0].id, JSON.stringify(result.rows[0])]
      );
      return res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error("ACADEMIC_CREATE_ERROR", {
        table,
        code: error.code,
        constraint: error.constraint,
        detail: error.detail
      });
      if (error.code === "23505") {
        return res.status(409).json({ message: "البيانات موجودة مسبقاً ولا يمكن تكرارها" });
      }
      if (error.code === "23503") {
        return res.status(400).json({ message: "بيانات مرتبطة بكيان غير موجود أو غير مطابق" });
      }
      if (error.code === "23514") {
        return res.status(400).json({ message: "القيمة المدخلة لا تحقق قيود البيانات المطلوبة" });
      }
      return res.status(400).json({ message: `تعذر إنشاء ${tableLabels[table] || "السجل"}` });
    }
  });

  router.put(`/${table}/:id`, async (req, res) => {
    if (table === "sections") {
      const allowed = fields(req.body);
      const names = Object.keys(allowed);
      if (!names.length) return res.status(400).json({ message: "No fields provided" });
      if (allowed.start_time === "") allowed.start_time = null;
      if (allowed.end_time === "") allowed.end_time = null;

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const existingResult = await client.query(
          "SELECT * FROM sections WHERE id = $1 FOR UPDATE",
          [req.params.id]
        );
        if (!existingResult.rows.length) {
          await client.query("ROLLBACK");
          return res.status(404).json({ message: "sections not found" });
        }

        const existing = existingResult.rows[0];
        const section = { ...existing, ...allowed };
        const timeError = validateSectionTimeRange(section);
        if (timeError) {
          await client.query("ROLLBACK");
          return res.status(400).json({ message: timeError });
        }

        const termIds = [...new Set([existing.term_id, section.term_id].filter(Boolean))]
          .map(String)
          .sort();
        await client.query(
          `SELECT id
           FROM terms
           WHERE id = ANY($1::uuid[])
           ORDER BY id
           FOR UPDATE`,
          [termIds]
        );

        const scheduleConflict = await findSectionScheduleConflict(
          client,
          section,
          req.params.id
        );
        if (scheduleConflict) {
          await client.query("ROLLBACK");
          return res.status(409).json({ message: scheduleConflict });
        }

        const values = Object.values(allowed);
        const setClause = names.map((name, index) => `${name} = $${index + 1}`).join(", ");
        const result = await client.query(
          `UPDATE sections
           SET ${setClause}
           WHERE id = $${names.length + 1}
           RETURNING *`,
          [...values, req.params.id]
        );
        if (result.rows.length) {
          await client.query(
            `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
             VALUES ($1, 'update', 'sections', $2, $3::jsonb)`,
            [req.user.id, result.rows[0].id, JSON.stringify(result.rows[0])]
          );
        }
        await client.query("COMMIT");
        return result.rows.length
          ? res.json(result.rows[0])
          : res.status(404).json({ message: "sections not found" });
      } catch (error) {
        await client.query("ROLLBACK");
        console.error("SECTION_UPDATE_ERROR", {
          code: error.code,
          constraint: error.constraint,
          detail: error.detail
        });
        if (error.code === "23505") {
          return res.status(409).json({ message: "هذه الشعبة موجودة بالفعل لنفس المادة والفصل ورقم الشعبة" });
        }
        return res.status(400).json({ message: "تعذر تحديث الشعبة بسبب بيانات غير صالحة" });
      } finally {
        client.release();
      }
    }

    const allowed = fields(req.body);
    const names = Object.keys(allowed);
    if (!names.length) return res.status(400).json({ message: "No fields provided" });
    const values = Object.values(allowed);
    const setClause = names.map((name, index) => `${name} = $${index + 1}`).join(", ");
    try {
      const result = await pool.query(
        `UPDATE ${table} SET ${setClause} WHERE id = $${names.length + 1} RETURNING *`,
        [...values, req.params.id]
      );
      if (result.rows.length) {
        await pool.query(
          `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
           VALUES ($1, 'update', $2, $3, $4::jsonb)`,
          [req.user.id, table, result.rows[0].id, JSON.stringify(result.rows[0])]
        );
      }
      return result.rows.length
        ? res.json(result.rows[0])
        : res.status(404).json({ message: `${table} not found` });
    } catch (error) {
      return res.status(400).json({ message: `Error updating ${table}`, error: error.detail });
    }
  });

  router.delete(`/${table}/:id`, async (req, res) => {
    try {
      let conflictMessage = null;

      if (table === "departments") {
        const related = await pool.query(
          "SELECT count(*)::int AS count FROM majors WHERE department_id = $1 AND is_active = true AND deleted_at IS NULL",
          [req.params.id]
        );
        if (related.rows[0].count > 0) {
          conflictMessage = "لا يمكن أرشفة هذا القسم لوجود تخصصات نشطة مرتبطة به";
        }
      }

      if (table === "majors") {
        const related = await pool.query(
          "SELECT count(*)::int AS count FROM students WHERE major_id = $1 AND is_active = true AND deleted_at IS NULL",
          [req.params.id]
        );
        if (related.rows[0].count > 0) {
          conflictMessage = "لا يمكن أرشفة هذا التخصص لوجود طلاب مسجلين فيه";
        }
      }

      if (table === "courses") {
        const sections = await pool.query(
          "SELECT count(*)::int AS count FROM sections WHERE course_id = $1 AND is_active = true AND deleted_at IS NULL",
          [req.params.id]
        );
        const prerequisites = await pool.query(
          `SELECT count(*)::int AS count FROM course_prerequisites
           WHERE (course_id = $1 OR prerequisite_course_id = $1)
             AND is_active = true AND deleted_at IS NULL`,
          [req.params.id]
        );
        if (sections.rows[0].count > 0 || prerequisites.rows[0].count > 0) {
          conflictMessage = "لا يمكن أرشفة هذه المادة لوجود شعب أو متطلبات سابقة مرتبطة بها";
        }
      }

      if (table === "terms") {
        const related = await pool.query(
          "SELECT count(*)::int AS count FROM sections WHERE term_id = $1 AND is_active = true AND deleted_at IS NULL",
          [req.params.id]
        );
        if (related.rows[0].count > 0) {
          conflictMessage = "لا يمكن أرشفة هذا الفصل لوجود شعب نشطة مرتبطة به";
        }
      }

      if (table === "sections") {
        const related = await pool.query(
          "SELECT count(*)::int AS count FROM enrollments WHERE section_id = $1 AND is_active = true AND deleted_at IS NULL",
          [req.params.id]
        );
        if (related.rows[0].count > 0) {
          conflictMessage = "لا يمكن أرشفة هذه الشعبة لوجود تسجيلات طلاب نشطة فيها";
        }
      }

      if (conflictMessage) {
        return res.status(409).json({ message: conflictMessage });
      }

      const result = await pool.query(
        `UPDATE ${table}
         SET is_active = false, deleted_at = NOW()
         WHERE id = $1 AND is_active = true AND deleted_at IS NULL
         RETURNING id`,
        [req.params.id]
      );

      if (result.rowCount) {
        await pool.query(
          `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
           VALUES ($1, 'archive', $2, $3, $4)`,
          [req.user.id, table, req.params.id, JSON.stringify({ is_active: false })]
        );
      }

      return result.rowCount
        ? res.status(200).json({ message: `تم أرشفة ${tableLabels[table] || table} بنجاح` })
        : res.status(404).json({ message: `${table} not found` });
    } catch (error) {
      return res.status(400).json({ message: `تعذر أرشفة ${tableLabels[table] || table}`, error: error.detail });
    }
  });

  router.post(`/${table}/:id/restore`, async (req, res) => {
    try {
      const result = await pool.query(
        `UPDATE ${table}
         SET is_active = true, deleted_at = NULL
         WHERE id = $1 AND deleted_at IS NOT NULL
         RETURNING id`,
        [req.params.id]
      );
      if (!result.rowCount) {
        return res.status(404).json({ message: `${tableLabels[table] || table} المؤرشف غير موجود` });
      }
      await pool.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
         VALUES ($1, 'restore', $2, $3, $4)`,
        [req.user.id, table, req.params.id, JSON.stringify({ is_active: true })]
      );
      return res.json({ message: `تمت استعادة ${tableLabels[table] || table} بنجاح` });
    } catch (error) {
      return res.status(400).json({ message: `تعذر استعادة ${tableLabels[table] || table}` });
    }
  });
};

const tableLabels = {
  departments: "القسم",
  majors: "التخصص",
  terms: "الفصل",
  sections: "الشعبة",
  course_prerequisites: "المتطلب السابق"
};

crud("departments",
  body => ({
    ...(body.name && { name: body.name }),
    ...(body.code && { code: body.code })
  }),
  body => ({ name: body.name, code: body.code }));

crud("majors",
  body => ({
    ...(body.department_id && { department_id: body.department_id }),
    ...(body.name && { name: body.name }),
    ...(body.code && { code: body.code }),
    ...(body.total_credits_required !== undefined && { total_credits_required: Number(body.total_credits_required) })
  }),
  body => ({
    department_id: body.department_id,
    name: body.name,
    code: body.code,
    total_credits_required: Number(body.total_credits_required)
  }));

crud("terms",
  body => ({
    ...(body.name && { name: body.name }),
    ...(body.start_date && { start_date: body.start_date }),
    ...(body.end_date && { end_date: body.end_date }),
    ...(body.is_active !== undefined && { is_active: Boolean(body.is_active) })
  }),
  body => ({
    name: body.name,
    start_date: body.start_date,
    end_date: body.end_date,
    is_active: body.is_active === true
  }));

crud("sections",
  body => ({
    ...(body.course_id && { course_id: body.course_id }),
    ...(body.term_id && { term_id: body.term_id }),
    ...(body.instructor_id !== undefined && { instructor_id: body.instructor_id || null }),
    ...(body.section_number && { section_number: body.section_number }),
    ...(body.days !== undefined && { days: body.days }),
    ...(body.start_time !== undefined && { start_time: body.start_time }),
    ...(body.end_time !== undefined && { end_time: body.end_time }),
    ...(body.room !== undefined && { room: body.room }),
    ...(body.capacity !== undefined && { capacity: Number(body.capacity) })
  }),
  body => ({
    course_id: body.course_id,
    term_id: body.term_id,
    instructor_id: body.instructor_id || null,
    section_number: body.section_number,
    days: body.days,
    start_time: body.start_time,
    end_time: body.end_time,
    room: body.room,
    capacity: Number(body.capacity)
  }));

router.get("/course_prerequisites", async (req, res) => {
  try {
    const includeArchived = req.query.include_archived === "true";
    const whereClause = includeArchived
      ? ""
      : "WHERE cp.is_active = true AND cp.deleted_at IS NULL";
    const result = await pool.query(
      `SELECT cp.course_id, cp.prerequisite_course_id,
              c.code AS course_code, c.name AS course_name,
              p.code AS prerequisite_code, p.name AS prerequisite_name
       FROM course_prerequisites cp
       JOIN courses c ON c.id = cp.course_id
       JOIN courses p ON p.id = cp.prerequisite_course_id
       ${whereClause}
       ORDER BY c.code, p.code`
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Error fetching course prerequisites" });
  }
});

router.post("/course_prerequisites", async (req, res) => {
  const { course_id, prerequisite_course_id } = req.body;
  if (!course_id || !prerequisite_course_id) {
    return res.status(400).json({ message: "course_id and prerequisite_course_id are required" });
  }
  if (course_id === prerequisite_course_id) {
    return res.status(400).json({ message: "A course cannot be a prerequisite for itself" });
  }
  try {
    const duplicate = await pool.query(
      `SELECT 1 FROM course_prerequisites
       WHERE course_id = $1
         AND prerequisite_course_id = $2
         AND is_active = true AND deleted_at IS NULL
       LIMIT 1`,
      [course_id, prerequisite_course_id]
    );
    if (duplicate.rows.length) {
      return res.status(409).json({ message: "هذا المتطلب السابق مرتبط بالمادة بالفعل" });
    }

    const cycle = await pool.query(
      `WITH RECURSIVE prerequisite_path(course_id) AS (
         SELECT $1::uuid
         UNION
         SELECT cp.prerequisite_course_id
         FROM course_prerequisites cp
         JOIN prerequisite_path pp ON cp.course_id = pp.course_id
         WHERE cp.is_active = true AND cp.deleted_at IS NULL
       )
       SELECT 1 FROM prerequisite_path WHERE course_id = $2 LIMIT 1`,
      [prerequisite_course_id, course_id]
    );
    if (cycle.rows.length) {
      return res.status(409).json({ message: "لا يمكن إضافة هذا المتطلب لأنه ينشئ دورة أو حلقة متطلبات" });
    }

    const activeCourses = await pool.query(
      `SELECT count(*)::int AS count
       FROM courses
       WHERE id IN ($1, $2)
         AND is_active = true AND deleted_at IS NULL`,
      [course_id, prerequisite_course_id]
    );
    if (activeCourses.rows[0].count !== 2) {
      return res.status(409).json({ message: "لا يمكن إضافة المتطلب السابق لمادتين غير نشطتين" });
    }
    await pool.query(
      `INSERT INTO course_prerequisites (course_id, prerequisite_course_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [course_id, prerequisite_course_id]
    );
    await pool.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'create', 'course_prerequisites', $2, $3::jsonb)`,
      [req.user.id, course_id, JSON.stringify({
        prerequisite_course_id
      })]
    );
    return res.status(201).json({ message: "Prerequisite added successfully" });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ message: "هذا المتطلب السابق مرتبط بالمادة بالفعل" });
    }
    return res.status(400).json({ message: "Error adding prerequisite" });
  }
});

router.delete("/course_prerequisites/:course_id/:prerequisite_course_id", async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE course_prerequisites
       SET is_active = false, deleted_at = NOW()
       WHERE course_id = $1 AND prerequisite_course_id = $2
         AND is_active = true AND deleted_at IS NULL
       RETURNING course_id`,
      [req.params.course_id, req.params.prerequisite_course_id]
    );
    if (result.rowCount) {
      await pool.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
         VALUES ($1, 'archive', 'course_prerequisites', $2, $3)`,
        [req.user.id, req.params.course_id, JSON.stringify({
          prerequisite_course_id: req.params.prerequisite_course_id,
          is_active: false
        })]
      );
    }
    return result.rowCount
      ? res.status(200).json({ message: "تم أرشفة المتطلب السابق بنجاح" })
      : res.status(404).json({ message: "Prerequisite not found" });
  } catch (error) {
    return res.status(400).json({ message: "Error deleting prerequisite" });
  }
});

router.get("/lookup", async (req, res) => {
  try {
    const includeArchived = req.query.include_archived === "true";
    const filter = includeArchived ? "" : " WHERE is_active = true AND deleted_at IS NULL";
    const [departments, majors, terms, courses, instructors] = await Promise.all([
      pool.query(`SELECT id, name, code FROM departments${includeArchived ? "" : filter} ORDER BY name`),
      pool.query(`SELECT id, department_id, name, code, total_credits_required FROM majors${includeArchived ? "" : filter} ORDER BY name`),
      pool.query(`SELECT id, name, is_active FROM terms${includeArchived ? "" : " WHERE is_active = true AND deleted_at IS NULL"} ORDER BY start_date`),
      pool.query(`SELECT id, code, name, credits FROM courses${includeArchived ? "" : filter} ORDER BY code`),
      pool.query(`SELECT i.id, i.employee_number, u.full_name
                  FROM instructors i JOIN users u ON u.id = i.user_id
                  ${includeArchived ? "" : "WHERE i.is_active = true AND i.deleted_at IS NULL"}
                  ORDER BY u.full_name`)
    ]);
    return res.json({
      departments: departments.rows,
      majors: majors.rows,
      terms: terms.rows,
      courses: courses.rows,
      instructors: instructors.rows
    });
  } catch (error) {
    return res.status(500).json({ message: "Error fetching lookup data" });
  }
});

module.exports = router;
