const express = require("express");
const { pool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/middleware");

const router = express.Router();
router.use(authenticate, requireRole("admin"));

const crud = (table, fields, createFields) => {
  router.get(`/${table}`, async (req, res) => {
    try {
      const result = await pool.query(`SELECT * FROM ${table} ORDER BY id`);
      return res.json(result.rows);
    } catch (error) {
      return res.status(500).json({ message: `Error fetching ${table}` });
    }
  });

  router.post(`/${table}`, async (req, res) => {
    const columns = createFields(req.body);
    const columnNames = Object.keys(columns);
    const values = Object.values(columns);
    const placeholders = columnNames.map((_, index) => `$${index + 1}`).join(", ");
    try {
      const result = await pool.query(
        `INSERT INTO ${table} (${columnNames.join(", ")}) VALUES (${placeholders}) RETURNING *`,
        values
      );
      return res.status(201).json(result.rows[0]);
    } catch (error) {
      return res.status(400).json({ message: `Error creating ${table}`, error: error.detail });
    }
  });

  router.put(`/${table}/:id`, async (req, res) => {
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
      return result.rows.length
        ? res.json(result.rows[0])
        : res.status(404).json({ message: `${table} not found` });
    } catch (error) {
      return res.status(400).json({ message: `Error updating ${table}`, error: error.detail });
    }
  });

  router.delete(`/${table}/:id`, async (req, res) => {
    try {
      const result = await pool.query(`DELETE FROM ${table} WHERE id = $1`, [req.params.id]);
      return result.rowCount
        ? res.status(200).json({ message: `${table} deleted successfully` })
        : res.status(404).json({ message: `${table} not found` });
    } catch (error) {
      return res.status(400).json({ message: `Error deleting ${table}`, error: error.detail });
    }
  });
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
    const result = await pool.query(
      `SELECT cp.course_id, cp.prerequisite_course_id,
              c.code AS course_code, c.name AS course_name,
              p.code AS prerequisite_code, p.name AS prerequisite_name
       FROM course_prerequisites cp
       JOIN courses c ON c.id = cp.course_id
       JOIN courses p ON p.id = cp.prerequisite_course_id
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
    await pool.query(
      `INSERT INTO course_prerequisites (course_id, prerequisite_course_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [course_id, prerequisite_course_id]
    );
    return res.status(201).json({ message: "Prerequisite added successfully" });
  } catch (error) {
    return res.status(400).json({ message: "Error adding prerequisite" });
  }
});

router.delete("/course_prerequisites/:course_id/:prerequisite_course_id", async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM course_prerequisites
       WHERE course_id = $1 AND prerequisite_course_id = $2`,
      [req.params.course_id, req.params.prerequisite_course_id]
    );
    return result.rowCount
      ? res.status(200).json({ message: "Prerequisite deleted successfully" })
      : res.status(404).json({ message: "Prerequisite not found" });
  } catch (error) {
    return res.status(400).json({ message: "Error deleting prerequisite" });
  }
});

router.get("/lookup", async (req, res) => {
  try {
    const [departments, majors, terms, courses, instructors] = await Promise.all([
      pool.query("SELECT id, name, code FROM departments ORDER BY name"),
      pool.query("SELECT id, department_id, name, code FROM majors ORDER BY name"),
      pool.query("SELECT id, name, is_active FROM terms ORDER BY start_date"),
      pool.query("SELECT id, code, name FROM courses ORDER BY code"),
      pool.query(`SELECT i.id, i.employee_number, u.full_name
                  FROM instructors i JOIN users u ON u.id = i.user_id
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
