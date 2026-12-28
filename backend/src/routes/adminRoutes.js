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
const { formatDays, hasTimeConflict } = require("../utils/scheduleDays");
const { isGradeReadOnly } = require("../utils/gradeWorkflow");
const { getUnmetPrerequisites } = require("../utils/prerequisites");

const router = express.Router();
const adminOnly = [authenticate, requireRole("admin")];
const registrarOrAdmin = [authenticate, requireRole("admin", "registrar")];

const resolveStudentId = async (client, requestedId) => {
  const result = await client.query(
    `SELECT id
     FROM students
     WHERE id::text = $1 OR user_id::text = $1
     ORDER BY (id::text = $1) DESC
     LIMIT 1
     FOR UPDATE`,
    [String(requestedId)]
  );
  return result.rows[0]?.id || null;
};

router.get("/users", ...adminOnly, async (req, res) => {
  const page = Number(req.query.page || 1);
  const role = String(req.query.role || "all").trim().toLowerCase();
  const status = String(req.query.status || "all").trim().toLowerCase();
  const search = String(req.query.search || "").trim().slice(0, 100);
  const allowedRoles = ["admin", "registrar", "instructor", "student"];
  const allowedStatuses = ["all", "active", "inactive", "archived"];

  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({ message: "رقم الصفحة غير صالح" });
  }
  if (role !== "all" && !allowedRoles.includes(role)) {
    return res.status(400).json({ message: "الدور المحدد غير صالح" });
  }
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: "الحالة المحددة غير صالحة" });
  }

  const conditions = [];
  const values = [];
  if (role !== "all") {
    values.push(role);
    conditions.push(`u.role = $${values.length}`);
  }
  if (status === "active") {
    conditions.push("u.is_active = true AND u.deleted_at IS NULL AND u.status = 'active'");
  } else if (status === "inactive") {
    conditions.push("u.deleted_at IS NULL AND (u.is_active = false OR u.status <> 'active')");
  } else if (status === "archived") {
    conditions.push("u.deleted_at IS NOT NULL");
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(u.full_name ILIKE $${values.length} OR u.email ILIKE $${values.length} OR u.phone ILIKE $${values.length})`
    );
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  try {
    const countResult = await pool.query(
      `SELECT count(*)::int AS total FROM users u ${whereClause}`,
      values
    );
    const total = countResult.rows[0].total;
    const totalPages = Math.ceil(total / 20);
    const currentPage = Math.min(page, Math.max(totalPages, 1));
    const offset = (currentPage - 1) * 20;
    const usersResult = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.address, u.role, u.status,
              u.is_active, u.deleted_at, u.created_at,
              i.department_id, d.name AS department_name, i.title
       FROM users u
       LEFT JOIN instructors i ON i.user_id = u.id
       LEFT JOIN departments d ON d.id = i.department_id
       ${whereClause}
       ORDER BY u.full_name, u.id
       LIMIT 20 OFFSET $${values.length + 1}`,
      [...values, offset]
    );
    return res.json({
      users: usersResult.rows,
      total,
      page: currentPage,
      pageSize: 20,
      totalPages
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    return res.status(500).json({ message: "تعذر تحميل المستخدمين" });
  }
});

router.put("/users/:id", ...adminOnly, validateUserInput, async (req, res) => {
  const { full_name, email, phone, address, password, role, status, department_id, title } = req.body;
  const normalizedRole = String(role || "").trim().toLowerCase();
  const normalizedStatus = String(status || "").trim().toLowerCase();

  if (!["admin", "registrar", "instructor"].includes(normalizedRole)) {
    return res.status(400).json({ message: "الدور المحدد غير صالح لهذه الصفحة" });
  }
  if (!["active", "inactive"].includes(normalizedStatus)) {
    return res.status(400).json({ message: "الحالة المحددة غير صالحة" });
  }
  if (normalizedRole === "instructor" && !department_id) {
    return res.status(400).json({ message: "القسم مطلوب لحساب المدرّس" });
  }
  if (req.params.id === req.user.id && normalizedStatus !== "active") {
    return res.status(409).json({ message: "لا يمكن تعطيل حساب الأدمن الحالي من هذه الصفحة" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      "SELECT id, role FROM users WHERE id = $1 FOR UPDATE",
      [req.params.id]
    );
    if (!target.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "المستخدم غير موجود" });
    }
    if (target.rows[0].role !== normalizedRole) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "لا يمكن نقل الحساب بين أقسام الإدارة" });
    }

    if (normalizedRole === "instructor") {
      const department = await client.query(
        `SELECT id FROM departments
         WHERE id = $1 AND is_active = true AND deleted_at IS NULL`,
        [department_id]
      );
      if (!department.rows.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "القسم المحدد غير موجود أو غير نشط" });
      }
    }

    const passwordHash = password ? await bcryptjs.hash(password, 10) : null;
    await client.query(
      `UPDATE users
       SET full_name = $1,
           email = $2,
           phone = $3,
           address = $4,
           status = $5,
           is_active = ($5 = 'active'),
           deleted_at = CASE WHEN $5 = 'active' THEN NULL ELSE deleted_at END,
           password_hash = COALESCE($6, password_hash)
       WHERE id = $7`,
      [full_name, email, phone, address, normalizedStatus, passwordHash, req.params.id]
    );

    if (normalizedRole === "instructor") {
      const instructor = await client.query(
        `UPDATE instructors
         SET department_id = $1,
             title = $2,
             is_active = ($4 = 'active'),
             deleted_at = CASE WHEN $4 = 'active' THEN NULL ELSE deleted_at END
         WHERE user_id = $3
         RETURNING id`,
        [department_id, title || null, req.params.id, normalizedStatus]
      );
      if (!instructor.rowCount) {
        await client.query("ROLLBACK");
        return res.status(409).json({ message: "سجل المدرّس المرتبط بالحساب غير موجود" });
      }
    }

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'update', 'users', $2, $3)`,
      [req.user.id, req.params.id, JSON.stringify({
        full_name,
        email,
        phone,
        address,
        role: normalizedRole,
        status: normalizedStatus,
        department_id: normalizedRole === "instructor" ? department_id : undefined,
        title: normalizedRole === "instructor" ? title || null : undefined
      })]
    );
    await client.query("COMMIT");
    return res.json({ message: "تم تحديث بيانات الحساب بنجاح" });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return res.status(409).json({ message: "البريد الإلكتروني مستخدم بالفعل" });
    }
    console.error("USER_UPDATE_ERROR", error);
    return res.status(500).json({ message: "تعذر تحديث بيانات الحساب" });
  } finally {
    client.release();
  }
});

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
  const {
    full_name,
    email,
    password,
    phone,
    address,
    role = "admin",
    major_id,
    department_id
  } = req.body;
  const normalizedRole = String(role).trim().toLowerCase();
  if (!["admin", "registrar", "instructor", "student"].includes(normalizedRole)) {
    return res.status(400).json({ message: "الدور المحدد غير مدعوم" });
  }
  if (!password) {
    return res.status(400).json({ message: "كلمة المرور مطلوبة" });
  }
  if (normalizedRole === "student" && !major_id) {
    return res.status(400).json({ message: "التخصص مطلوب لحساب الطالب" });
  }
  if (normalizedRole === "instructor" && !department_id) {
    return res.status(400).json({ message: "القسم مطلوب لحساب المدرّس" });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = await bcryptjs.hash(password, 10);
    if (normalizedRole === "student") {
      const major = await client.query(
        `SELECT id FROM majors
         WHERE id = $1 AND is_active = true AND deleted_at IS NULL`,
        [major_id]
      );
      if (!major.rows.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "التخصص المحدد غير موجود أو غير نشط" });
      }
    }
    if (normalizedRole === "instructor") {
      const department = await client.query(
        `SELECT id FROM departments
         WHERE id = $1 AND is_active = true AND deleted_at IS NULL`,
        [department_id]
      );
      if (!department.rows.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ message: "القسم المحدد غير موجود أو غير نشط" });
      }
    }

    const result = await client.query(
      `INSERT INTO users
       (full_name, email, password_hash, role, phone, address, status, is_active, deleted_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'active', true, NULL)
       RETURNING id`,
      [full_name, email, passwordHash, normalizedRole, phone, address]
    );

    if (normalizedRole === "student") {
      const countResult = await client.query("SELECT COUNT(*)::int AS count FROM students");
      const studentNumber = `STU-${new Date().getFullYear()}-${String(countResult.rows[0].count + 1).padStart(3, "0")}`;
      await client.query(
        `INSERT INTO students
         (user_id, student_number, major_id, enrollment_year, current_gpa, academic_status, is_active, deleted_at)
         VALUES ($1, $2, $3, $4, 0.00, 'active', true, NULL)`,
        [result.rows[0].id, studentNumber, major_id, new Date().getFullYear()]
      );
    }

    if (normalizedRole === "instructor") {
      const countResult = await client.query("SELECT COUNT(*)::int AS count FROM instructors");
      const employeeNumber = `EMP-${new Date().getFullYear()}-${String(countResult.rows[0].count + 1).padStart(3, "0")}`;
      await client.query(
        `INSERT INTO instructors
         (user_id, employee_number, department_id, title, is_active, deleted_at)
         VALUES ($1, $2, $3, NULL, true, NULL)`,
        [result.rows[0].id, employeeNumber, department_id]
      );
    }

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'create', 'users', $2, $3)`,
      [req.user.id, result.rows[0].id, JSON.stringify({ role: normalizedRole })]
    );
    await client.query("COMMIT");
    return res.status(201).json({
      message: "تم إنشاء المستخدم بنجاح",
      id: result.rows[0].id
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return res.status(409).json({ message: "البريد الإلكتروني مستخدم بالفعل" });
    }
    return res.status(500).json({ message: "تعذر إنشاء المستخدم" });
  } finally {
    client.release();
  }
});

router.delete("/profile/:id", ...adminOnly, async (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(409).json({ message: "لا يمكن أرشفة حساب الأدمن الحالي" });
    }
    const activeAdmins = await pool.query(
      "SELECT count(*)::int AS count FROM users WHERE role = 'admin' AND is_active = true AND deleted_at IS NULL"
    );
    const target = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'admin' AND is_active = true AND deleted_at IS NULL",
      [req.params.id]
    );
    if (!target.rows.length) {
      return res.status(404).json({ message: "Admin not found" });
    }
    if (activeAdmins.rows[0].count <= 1) {
      return res.status(409).json({ message: "لا يمكن أرشفة آخر حساب أدمن نشط" });
    }
    const result = await pool.query(
      "UPDATE users SET is_active = false, deleted_at = NOW(), status = 'inactive' WHERE id = $1 AND role = 'admin' RETURNING id",
      [req.params.id]
    );
    await pool.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'archive', 'users', $2, $3)`,
      [req.user.id, req.params.id, JSON.stringify({ is_active: false })]
    );
    return result.rowCount
      ? res.status(200).json({ message: "تم أرشفة حساب الأدمن بنجاح" })
      : res.status(404).json({ message: "Admin not found" });
  } catch (error) {
    return res.status(500).json({ message: "Error deleting admin" });
  }
});

router.post("/profile/:id/restore", ...adminOnly, async (req, res) => {
  const result = await pool.query(
    `UPDATE users
     SET is_active = true, deleted_at = NULL, status = 'active'
     WHERE id = $1 AND role = 'admin' AND deleted_at IS NOT NULL
     RETURNING id`,
    [req.params.id]
  );
  if (!result.rowCount) {
    return res.status(404).json({ message: "الأدمن المؤرشف غير موجود" });
  }
  await pool.query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
     VALUES ($1, 'restore', 'users', $2, $3)`,
    [req.user.id, req.params.id, JSON.stringify({ is_active: true })]
  );
  return res.json({ message: "تمت استعادة حساب الأدمن بنجاح" });
});

router.post("/add-student", ...registrarOrAdmin, validateUserInput, async (req, res) => {
  const { full_name, email, password, phone, address, status, major_id } = req.body;
  if (!password) {
    return res.status(400).json({ message: "Please provide all required fields" });
  }
  if (!major_id) {
    return res.status(400).json({ message: "التخصص مطلوب لإضافة الطالب" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const passwordHash = await bcryptjs.hash(password, 10);
    const majorResult = await client.query(
      `SELECT id FROM majors
       WHERE id = $1
         AND is_active = true AND deleted_at IS NULL
       LIMIT 1`,
      [major_id]
    );
    if (majorResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "التخصص المحدد غير موجود أو غير نشط" });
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

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'create_student', 'students', $2, $3::jsonb)`,
      [req.user.id, studentResult.rows[0].id, JSON.stringify({
        major_id: majorResult.rows[0].id,
        email
      })]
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

router.get("/students", ...registrarOrAdmin, async (req, res) => {
  try {
    const includeArchived = req.query.include_archived === "true";
    const activeFilter = includeArchived
      ? ""
      : "WHERE s.is_active = true AND s.deleted_at IS NULL";
    const result = await pool.query(
      `SELECT s.id, u.full_name, u.email, u.phone, u.address, u.status,
              s.student_number, s.enrollment_year, s.current_gpa, s.academic_status,
              m.name AS major_name
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN majors m ON m.id = s.major_id
       ${activeFilter}
       ORDER BY u.full_name`
    );
    return res.json(result.rows);
  } catch (error) {
    return res.status(500).json({ message: "Error fetching students" });
  }
});

router.put("/student/:id", ...registrarOrAdmin, validateUserInput, async (req, res) => {
  const { full_name, email, phone, address, status } = req.body;
  const normalizedStatus = ["نشط", "active"].includes(status)
    ? "active"
    : "inactive";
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
       SET full_name = $1,
           email = $2,
           phone = $3,
           address = $4,
           status = $5,
           is_active = $6,
           deleted_at = CASE WHEN $6 THEN NULL ELSE NOW() END
       WHERE id = $7`,
      [
        full_name,
        email,
        phone,
        address,
        normalizedStatus,
        normalizedStatus === "active",
        studentResult.rows[0].user_id
      ]
    );
    await client.query(
      `UPDATE students
       SET academic_status = $1,
           is_active = $2,
           deleted_at = CASE WHEN $2 THEN NULL ELSE NOW() END
       WHERE id = $3`,
      [
        normalizedStatus === "active" ? "active" : "inactive",
        normalizedStatus === "active",
        req.params.id
      ]
    );
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'update_student', 'students', $2, $3::jsonb)`,
      [req.user.id, req.params.id, JSON.stringify({
        full_name,
        email,
        phone,
        address,
        status: normalizedStatus,
        academic_status: normalizedStatus === "active" ? "active" : "inactive"
      })]
    );
    await client.query("COMMIT");
    return res.json({
      message: normalizedStatus === "active"
        ? "تم تفعيل الطالب بنجاح"
        : "تم إلغاء تفعيل الطالب بنجاح"
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("STUDENT_UPDATE_ERROR", { code: error.code, constraint: error.constraint, detail: error.detail });
    return res.status(400).json({ message: "تعذر تحديث بيانات الطالب" });
  } finally {
    client.release();
  }
});

router.delete("/student/:id", ...registrarOrAdmin, async (req, res) => {
  try {
    const activeEnrollments = await pool.query(
      "SELECT count(*)::int AS count FROM enrollments WHERE student_id = $1 AND is_active = true AND deleted_at IS NULL",
      [req.params.id]
    );
    if (activeEnrollments.rows[0].count > 0) {
      return res.status(409).json({ message: "لا يمكن أرشفة الطالب لوجود تسجيلات أو مواد نشطة مرتبطة به" });
    }
    const result = await pool.query(
      `UPDATE users u
       SET is_active = false, deleted_at = NOW(), status = 'inactive'
       FROM students s
       WHERE s.user_id = u.id
         AND s.id = $1
         AND s.is_active = true
         AND s.deleted_at IS NULL
       RETURNING s.id`,
      [req.params.id]
    );
    await pool.query(
      `UPDATE students
       SET is_active = false, deleted_at = NOW(), academic_status = 'inactive'
       WHERE id = $1`,
      [req.params.id]
    );
    if (result.rowCount) {
      await pool.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
         VALUES ($1, 'archive', 'students', $2, $3)`,
        [req.user.id, req.params.id, JSON.stringify({ is_active: false })]
      );
    }
    return result.rowCount
      ? res.json({ message: "تم أرشفة الطالب بنجاح" })
      : res.status(404).json({ message: "Student not found" });
  } catch (error) {
    return res.status(500).json({ message: "Error deleting student" });
  }
});

router.post("/student/:id/restore", ...registrarOrAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const student = await client.query(
      "SELECT user_id FROM students WHERE id = $1 AND deleted_at IS NOT NULL",
      [req.params.id]
    );
    if (!student.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "الطالب المؤرشف غير موجود" });
    }
    await client.query(
      `UPDATE users
       SET is_active = true, deleted_at = NULL, status = 'active'
       WHERE id = $1`,
      [student.rows[0].user_id]
    );
    await client.query(
      `UPDATE students
       SET is_active = true, deleted_at = NULL, academic_status = 'active'
       WHERE id = $1`,
      [req.params.id]
    );
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'restore', 'students', $2, $3)`,
      [req.user.id, req.params.id, JSON.stringify({ is_active: true })]
    );
    await client.query("COMMIT");
    return res.json({ message: "تمت استعادة الطالب بنجاح" });
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(400).json({ message: "تعذر استعادة الطالب" });
  } finally {
    client.release();
  }
});

router.post("/course", ...registrarOrAdmin, validateCredits, async (req, res) => {
  const { name, department_id, credits, code, description, major_id } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: "اسم المادة مطلوب" });
  }
  if (!code || !String(code).trim()) {
    return res.status(400).json({ message: "رمز المادة مطلوب" });
  }
  if (!department_id) {
    return res.status(400).json({ message: "القسم مطلوب" });
  }
  if (credits === undefined || credits === null || credits === "" || Number(credits) <= 0) {
    return res.status(400).json({ message: "الساعات المعتمدة مطلوبة" });
  }
  try {
    const departmentResult = await pool.query(
      `SELECT id FROM departments
       WHERE id = $1
         AND is_active = true AND deleted_at IS NULL
       LIMIT 1`,
      [department_id]
    );
    if (departmentResult.rows.length === 0) {
      return res.status(400).json({ message: "القسم المحدد غير موجود أو غير نشط" });
    }

    if (major_id) {
      const majorResult = await pool.query(
        `SELECT id FROM majors
         WHERE id = $1
           AND department_id = $2
           AND is_active = true AND deleted_at IS NULL
         LIMIT 1`,
        [major_id, departmentResult.rows[0].id]
      );
      if (majorResult.rows.length === 0) {
        return res.status(400).json({ message: "التخصص المحدد غير موجود أو لا ينتمي إلى هذا القسم" });
      }
    }

    const courseCode = String(code).trim().toUpperCase();
    const insertedCourse = await pool.query(
      `INSERT INTO courses (department_id, code, name, credits, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [departmentResult.rows[0].id, courseCode, name, Number(credits), description || null]
    );
    await pool.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'create_course', 'courses', $2, $3::jsonb)`,
      [req.user.id, insertedCourse.rows[0].id, JSON.stringify({
        department_id: departmentResult.rows[0].id,
        code: courseCode,
        name,
        credits: Number(credits)
      })]
    );
    return res.status(201).json({ message: "تمت إضافة المادة بنجاح" });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(400).json({ message: "رمز المادة مستخدم بالفعل" });
    }
    return res.status(400).json({ message: "تعذر إضافة المادة" });
  }
});

router.post("/student-course", ...registrarOrAdmin, async (req, res) => {
  const { student_id, course_id, section_id } = req.body;
  if (!student_id) {
    return res.status(400).json({ message: "الطالب مطلوب لتسجيل المادة" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const resolvedStudentId = await resolveStudentId(client, student_id);
    if (!resolvedStudentId) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "الطالب غير موجود" });
    }

    let sectionResult;
    if (section_id) {
      sectionResult = await client.query(
        `SELECT sec.id, sec.course_id, sec.capacity, sec.term_id, sec.days, sec.start_time, sec.end_time
         FROM sections sec
         JOIN courses c ON c.id = sec.course_id
         JOIN terms t ON t.id = sec.term_id
         WHERE sec.id = $1
           AND sec.is_active = true AND sec.deleted_at IS NULL
           AND c.is_active = true AND c.deleted_at IS NULL
           AND t.is_active = true AND t.deleted_at IS NULL
         FOR UPDATE OF sec`,
        [section_id]
      );
    } else if (course_id) {
      sectionResult = await client.query(
        `SELECT sec.id, sec.course_id, sec.capacity, sec.term_id, sec.days, sec.start_time, sec.end_time
         FROM sections sec
         JOIN courses c ON c.id = sec.course_id
         JOIN terms t ON t.id = sec.term_id
         WHERE sec.course_id = $1
           AND sec.is_active = true AND sec.deleted_at IS NULL
           AND c.is_active = true AND c.deleted_at IS NULL
           AND t.is_active = true AND t.deleted_at IS NULL
         ORDER BY sec.id
         LIMIT 1
         FOR UPDATE OF sec`,
        [course_id]
      );
    } else {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "يجب اختيار شعبة أو مادة للتسجيل" });
    }

    if (sectionResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "لا توجد شعبة نشطة مرتبطة بهذه المادة في فصل نشط" });
    }

    const section = sectionResult.rows[0];
    const activeEnrollment = await client.query(
      `SELECT e.id
       FROM enrollments e
       JOIN sections existing_section ON existing_section.id = e.section_id
       WHERE e.student_id = $1
         AND (e.section_id = $2 OR
              (existing_section.course_id = $3 AND e.term_id = $4))
         AND e.status = 'enrolled'
         AND e.is_active = true
         AND e.deleted_at IS NULL
       LIMIT 1
       FOR UPDATE OF e`,
      [resolvedStudentId, section.id, section.course_id, section.term_id]
    );
    if (activeEnrollment.rows.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "الطالب مسجّل في هذه المادة مسبقاً" });
    }

    const unmetPrerequisites = await getUnmetPrerequisites(
      client,
      resolvedStudentId,
      section.course_id
    );
    if (unmetPrerequisites.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        message: "لا يمكن تسجيل الطالب قبل اجتياز المتطلبات السابقة",
        unmet_prerequisites: unmetPrerequisites
      });
    }

    const previousEnrollment = await client.query(
      `SELECT id
       FROM enrollments
       WHERE student_id = $1 AND section_id = $2
        AND (status = 'dropped' OR is_active = false OR deleted_at IS NOT NULL)
       ORDER BY enrolled_at DESC
       LIMIT 1
       FOR UPDATE`,
      [resolvedStudentId, section.id]
    );

    const countResult = await client.query(
      `SELECT COUNT(*)::int AS enrolled_count
       FROM enrollments
       WHERE section_id = $1
         AND status = 'enrolled'
         AND is_active = true
         AND deleted_at IS NULL`,
      [section.id]
    );
    const enrolledCount = countResult.rows[0].enrolled_count;
    if (enrolledCount >= section.capacity) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "الشعبة مكتملة ولا توجد مقاعد متاحة (السعة القصوى مستوفاة)" });
    }

    const currentSections = await client.query(
      `SELECT sec.days, sec.start_time, sec.end_time
       FROM enrollments e
       JOIN sections sec ON sec.id = e.section_id
       WHERE e.student_id = $1
         AND e.term_id = $2
         AND e.status = 'enrolled'
         AND e.is_active = true
         AND e.deleted_at IS NULL
         AND sec.is_active = true
         AND sec.deleted_at IS NULL`,
      [resolvedStudentId, section.term_id]
    );
    if (currentSections.rows.some(existing => hasTimeConflict(section, existing))) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        message: "يوجد تعارض في أيام أو أوقات هذه الشعبة مع شعبة مسجلة للطالب في الفصل نفسه"
      });
    }

    const enrollment = previousEnrollment.rows.length
      ? await client.query(
          `UPDATE enrollments
           SET status = 'enrolled',
               is_active = true,
               deleted_at = NULL,
               enrolled_at = NOW()
           WHERE id = $1
           RETURNING id`,
          [previousEnrollment.rows[0].id]
        )
      : await client.query(
          `INSERT INTO enrollments
           (student_id, section_id, term_id, status, is_active, deleted_at)
           VALUES ($1, $2, $3, 'enrolled', true, NULL)
           RETURNING id`,
          [resolvedStudentId, section.id, section.term_id]
        );
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'enroll_student', 'enrollments', $2, $3::jsonb)`,
      [req.user.id, enrollment.rows[0].id, JSON.stringify({
        student_id: resolvedStudentId,
        section_id: section.id,
        term_id: section.term_id
      })]
    );
    await client.query("COMMIT");
    return res.status(201).json({ message: "تم تسجيل الطالب في الشعبة بنجاح" });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return res.status(409).json({ message: "الطالب مسجّل في هذه المادة مسبقاً" });
    }
    console.error("STUDENT_COURSE_ENROLL_ERROR", {
      code: error.code,
      constraint: error.constraint,
      detail: error.detail
    });
    return res.status(400).json({ message: "تعذر تسجيل الطالب في الشعبة" });
  } finally {
    client.release();
  }
});

router.get("/student-course", ...registrarOrAdmin, async (req, res) => {
  try {
    const studentId = req.query.student_id;
    if (studentId) {
      const result = await pool.query(
        `SELECT e.id AS enrollment_id,
                e.status,
                c.id AS course_id,
                c.code AS course_code,
                c.name AS course_name,
                sec.id AS section_id,
                sec.section_number,
                sec.days,
                sec.start_time,
                sec.end_time,
                sec.room,
                t.name AS term_name,
                u.full_name AS instructor_name
         FROM enrollments e
         JOIN students s ON s.id = e.student_id
         JOIN sections sec ON sec.id = e.section_id
         JOIN courses c ON c.id = sec.course_id
         JOIN terms t ON t.id = sec.term_id
         LEFT JOIN instructors i ON i.id = sec.instructor_id
         LEFT JOIN users u ON u.id = i.user_id
         WHERE e.student_id = $1
           AND e.status = 'enrolled'
           AND e.is_active = true
           AND e.deleted_at IS NULL
         ORDER BY t.start_date DESC, c.code, sec.section_number`,
        [studentId]
      );
      return res.status(200).json(result.rows.map(registration => ({
        ...registration,
        days: formatDays(registration.days)
      })));
    }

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

router.delete("/student-course/:student_id/:section_id", ...registrarOrAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const resolvedStudentId = await resolveStudentId(client, req.params.student_id);
    if (!resolvedStudentId) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "الطالب غير موجود" });
    }
    const result = await client.query(
      `UPDATE enrollments
       SET is_active = false, deleted_at = NOW(), status = 'dropped'
       WHERE student_id = $1
         AND section_id = $2
         AND status = 'enrolled'
         AND is_active = true
         AND deleted_at IS NULL
       RETURNING id`,
      [resolvedStudentId, req.params.section_id]
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "لا يوجد تسجيل نشط لهذه المادة في الشعبة" });
    }
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, 'drop_student_course', 'enrollments', $2, $3::jsonb)`,
      [req.user.id, result.rows[0].id, JSON.stringify({
        student_id: resolvedStudentId,
        section_id: req.params.section_id,
        status: "dropped"
      })]
    );
    await client.query("COMMIT");
    return res.status(200).json({ message: "تم سحب المادة من الطالب بنجاح" });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("STUDENT_COURSE_DROP_ERROR", { code: error.code, detail: error.detail });
    return res.status(400).json({ message: "تعذر سحب المادة من الطالب" });
  } finally {
    client.release();
  }
});

router.delete("/student-course/:student_id", ...registrarOrAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const resolvedStudentId = await resolveStudentId(client, req.params.student_id);
    if (!resolvedStudentId) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "الطالب غير موجود" });
    }
    const result = await client.query(
      `UPDATE enrollments
       SET is_active = false, deleted_at = NOW(), status = 'dropped'
       WHERE student_id = $1
         AND status = 'enrolled'
         AND is_active = true
         AND deleted_at IS NULL
       RETURNING id`,
      [resolvedStudentId]
    );
    if (result.rowCount) {
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
         VALUES ($1, 'drop_student_courses', 'students', $2, $3::jsonb)`,
        [req.user.id, resolvedStudentId, JSON.stringify({ status: "dropped" })]
      );
    }
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "لا توجد مواد مسجّلة لهذا الطالب" });
    }
    await client.query("COMMIT");
    return res.status(200).json({ message: "تم سحب جميع مواد الطالب بنجاح" });
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(400).json({ message: "تعذر سحب مواد الطالب" });
  } finally {
    client.release();
  }
});

router.get("/courses", ...registrarOrAdmin, async (req, res) => {
  try {
    const includeArchived = req.query.include_archived === "true";
    const activeFilter = includeArchived
      ? ""
      : "WHERE c.is_active = true AND c.deleted_at IS NULL";
    const result = await pool.query(
      `SELECT c.id, c.code, c.name, c.credits, c.description, c.department_id,
              d.name AS department
       FROM courses c
       JOIN departments d ON d.id = c.department_id
       ${activeFilter}
       ORDER BY c.code`
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    return res.status(400).json({ message: "Error showing all courses" });
  }
});

router.put("/course/:id", ...registrarOrAdmin, validateCredits, async (req, res) => {
  const { name, department, department_id, credits, code, description } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: "اسم المادة مطلوب" });
  }
  if (!code || !String(code).trim()) {
    return res.status(400).json({ message: "رمز المادة مطلوب" });
  }
  try {
    const departmentResult = department_id
      ? await pool.query(
          `SELECT id FROM departments
           WHERE id = $1 AND is_active = true AND deleted_at IS NULL LIMIT 1`,
          [department_id]
        )
      : await pool.query(
          `SELECT id FROM departments
           WHERE (name = $1 OR code = $1)
             AND is_active = true AND deleted_at IS NULL LIMIT 1`,
          [department]
        );
    if (departmentResult.rows.length === 0) {
      return res.status(400).json({ message: "القسم المحدد غير موجود أو غير نشط" });
    }
    const result = await pool.query(
      `UPDATE courses
       SET code = COALESCE($1, code), name = $2, department_id = $3,
           credits = $4, description = $5
       WHERE id = $6`,
      [code || null, name, departmentResult.rows[0].id, Number(credits), description || null, req.params.id]
    );
    if (result.rowCount) {
      await pool.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
         VALUES ($1, 'update_course', 'courses', $2, $3::jsonb)`,
        [req.user.id, req.params.id, JSON.stringify({
          code,
          name,
          department_id: departmentResult.rows[0].id,
          credits: Number(credits)
        })]
      );
    }
    return result.rowCount
      ? res.status(200).json({ message: "Course updated successfully" })
      : res.status(404).json({ message: "Course not found" });
  } catch (error) {
    return res.status(400).json({ message: "Error updating course" });
  }
});

router.delete("/course/:id", ...registrarOrAdmin, async (req, res) => {
  try {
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
      return res.status(409).json({ message: "لا يمكن أرشفة هذه المادة لوجود شعب أو متطلبات سابقة مرتبطة بها" });
    }
    const result = await pool.query(
      `UPDATE courses
       SET is_active = false, deleted_at = NOW()
       WHERE id = $1 AND is_active = true AND deleted_at IS NULL
       RETURNING id`,
      [req.params.id]
    );
    if (result.rowCount) {
      await pool.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
         VALUES ($1, 'archive', 'courses', $2, $3)`,
        [req.user.id, req.params.id, JSON.stringify({ is_active: false })]
      );
    }
    return result.rowCount
      ? res.status(200).json({ message: "تم أرشفة المادة بنجاح" })
      : res.status(404).json({ message: "Course not found" });
  } catch (error) {
    return res.status(400).json({ message: "Error deleting course" });
  }
});

router.post("/course/:id/restore", ...registrarOrAdmin, async (req, res) => {
  const result = await pool.query(
    `UPDATE courses
     SET is_active = true, deleted_at = NULL
     WHERE id = $1 AND deleted_at IS NOT NULL
     RETURNING id`,
    [req.params.id]
  );
  if (!result.rowCount) {
    return res.status(404).json({ message: "المادة المؤرشفة غير موجودة" });
  }
  await pool.query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, new_values)
     VALUES ($1, 'restore', 'courses', $2, $3)`,
    [req.user.id, req.params.id, JSON.stringify({ is_active: true })]
  );
  return res.json({ message: "تمت استعادة المادة بنجاح" });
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
      `SELECT e.id, g.workflow_status
       FROM enrollments e
       JOIN sections sec ON sec.id = e.section_id
       LEFT JOIN grades g ON g.enrollment_id = e.id
       WHERE e.student_id = $1 AND sec.course_id = $2
       LIMIT 1`,
      [student_id, course_id]
    );
    if (enrollmentResult.rows.length === 0) {
      return res.status(404).json({ message: "لم يتم العثور على تسجيل الطالب للمادة" });
    }
    if (isGradeReadOnly(enrollmentResult.rows[0].workflow_status)) {
      return res.status(409).json({ message: "يجب إعادة فتح الدرجة من المدير قبل تعديلها" });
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
       WHERE grades.workflow_status NOT IN ('locked', 'published')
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
    if (!result.rows.length) {
      return res.status(409).json({ message: "يجب إعادة فتح الدرجة من المدير قبل تعديلها" });
    }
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
    const currentGrade = await pool.query(
      "SELECT workflow_status FROM grades WHERE id = $1",
      [req.params.id]
    );
    if (!currentGrade.rows.length) {
      return res.status(404).json({ message: "لم يتم العثور على الدرجة لتحديثها" });
    }
    if (isGradeReadOnly(currentGrade.rows[0].workflow_status)) {
      return res.status(409).json({ message: "يجب إعادة فتح الدرجة من المدير قبل تعديلها" });
    }

    const total = midterm + final;
    const status = total >= 50 ? "pass" : "fail";
    const letterGrade = total >= 90 ? "A" : total >= 80 ? "B" : total >= 70 ? "C" : total >= 60 ? "D" : "F";
    const gradePoints = total >= 90 ? 4 : total >= 80 ? 3 : total >= 70 ? 2 : total >= 60 ? 1 : 0;
    const result = await pool.query(
      `UPDATE grades
       SET midterm = $1, final = $2, total = $3, letter_grade = $4,
           grade_points = $5, status = $6, updated_by = $7, updated_at = NOW()
       WHERE id = $8 AND workflow_status NOT IN ('locked', 'published')
       RETURNING id`,
      [midterm, final, total, letterGrade, gradePoints, status, req.user.id, req.params.id]
    );
    return result.rowCount
      ? res.status(200).json({ message: "تم تحديث الدرجة بنجاح" })
      : res.status(409).json({ message: "يجب إعادة فتح الدرجة من المدير قبل تعديلها" });
  } catch (error) {
    return res.status(500).json({ message: "حدث خطأ أثناء تحديث الدرجة" });
  }
});

router.post("/grade/:id/reopen", ...adminOnly, async (req, res) => {
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!reason || reason.length > 1000) {
    return res.status(400).json({ message: "سبب إعادة فتح الدرجة مطلوب (بحد أقصى 1000 حرف)" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const gradeResult = await client.query(
      "SELECT id, workflow_status FROM grades WHERE id = $1 FOR UPDATE",
      [req.params.id]
    );
    if (!gradeResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "لم يتم العثور على الدرجة" });
    }
    const oldGrade = gradeResult.rows[0];
    if (!isGradeReadOnly(oldGrade.workflow_status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "يمكن إعادة فتح الدرجات المقفلة أو المنشورة فقط" });
    }

    const updated = await client.query(
      `UPDATE grades
       SET workflow_status = 'draft', updated_by = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [req.user.id, req.params.id]
    );
    await client.query(
      `INSERT INTO audit_logs
       (actor_user_id, action, entity_type, entity_id, old_values, new_values)
       VALUES ($1, 'reopen_grade', 'grade', $2, $3::jsonb, $4::jsonb)`,
      [
        req.user.id,
        req.params.id,
        JSON.stringify({ workflow_status: oldGrade.workflow_status }),
        JSON.stringify({ workflow_status: "draft", reason })
      ]
    );
    await client.query("COMMIT");
    return res.status(200).json({
      message: "تمت إعادة فتح الدرجة",
      grade: updated.rows[0]
    });
  } catch (error) {
    await client.query("ROLLBACK");
    return res.status(500).json({ message: "تعذر إعادة فتح الدرجة" });
  } finally {
    client.release();
  }
});

module.exports = router;
