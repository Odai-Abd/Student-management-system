const express = require("express");
const { pool } = require("../config/db");
const { authenticate, requireRole } = require("../middleware/middleware");
const { formatDays, hasTimeConflict } = require("../utils/scheduleDays");
const { getUnmetPrerequisites } = require("../utils/prerequisites");

const router = express.Router();

const getStudentByUser = async (userId) => {
  const result = await pool.query(
    "SELECT id, major_id, enrollment_year, current_gpa, academic_status FROM students WHERE user_id = $1",
    [userId]
  );
  return result.rows[0] || null;
};

const studentOwnsProfile = async (req, res, next) => {
  const role = String(req.user?.role || "").trim().toLowerCase();
  if (role === "admin") {
    return next();
  }

  try {
    if (role === "student") {
      const result = await pool.query(
        "SELECT id FROM students WHERE user_id = $1",
        [req.user.id]
      );
      if (result.rows.length && String(result.rows[0].id) === String(req.params.id)) {
        return next();
      }
      return res.status(403).json({ message: "Cannot access another student's data" });
    }

    if (role === "instructor") {
      const result = await pool.query(
        `SELECT 1
         FROM students s
         JOIN enrollments e ON e.student_id = s.id
         JOIN sections sec ON sec.id = e.section_id
         JOIN instructors i ON i.id = sec.instructor_id
         WHERE s.id = $1
           AND i.user_id = $2
           AND e.status = 'enrolled'
           AND e.is_active = true
           AND e.deleted_at IS NULL
           AND sec.is_active = true
           AND sec.deleted_at IS NULL
         LIMIT 1`,
        [req.params.id, req.user.id]
      );
      if (result.rows.length) return next();
      return res.status(403).json({ message: "Student is outside your active sections" });
    }

    return res.status(403).json({ message: "Insufficient permissions" });
  } catch (error) {
    return res.status(500).json({ message: "Database error" });
  }
};

const isInstructorRequest = (req) =>
  String(req.user?.role || "").trim().toLowerCase() === "instructor";

const instructorEnrollmentScope = (req) => isInstructorRequest(req)
  ? {
      isInstructor: true,
      clause: `AND e.status = 'enrolled'
               AND e.is_active = true
               AND e.deleted_at IS NULL
               AND sec.is_active = true
               AND sec.deleted_at IS NULL
               AND sec.instructor_id = (
                 SELECT id FROM instructors WHERE user_id = $2
               )`,
      values: [req.params.id, req.user.id]
    }
  : { isInstructor: false, clause: "", values: [req.params.id] };

const denyStudentSelfEnrollment = (_req, res) =>
  res.status(403).json({ message: "التسجيل والسحب الذاتي غير متاحين؛ يرجى مراجعة شؤون القبول والتسجيل" });

router.post(
  "/sections/:sectionId/enroll",
  authenticate,
  requireRole("student"),
  denyStudentSelfEnrollment
);
router.delete(
  "/sections/:sectionId/enroll",
  authenticate,
  requireRole("student"),
  denyStudentSelfEnrollment
);

router.get(
  "/profile/:id",
  authenticate,
  requireRole("student", "admin"),
  studentOwnsProfile,
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT u.id, u.full_name, u.email, u.phone, u.address, u.status,
                s.student_number, s.enrollment_year, s.current_gpa, s.academic_status
         FROM students s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = $1`,
        [req.params.id]
      );

      router.get(
        "/me/profile",
        authenticate,
        requireRole("student"),
        async (req, res) => {
          try {
            const student = await getStudentByUser(req.user.id);
            if (!student) return res.status(404).json({ message: "Student profile not found" });
            const result = await pool.query(
              `SELECT u.full_name, u.email, u.phone, u.address, u.status,
                      s.student_number, s.enrollment_year, s.current_gpa, s.academic_status
               FROM users u
               JOIN students s ON s.user_id = u.id
               WHERE u.id = $1`,
              [req.user.id]
            );
            return res.json(result.rows[0]);
          } catch (error) {
            return res.status(500).json({ message: "Error fetching student profile" });
          }
        }
      );

      router.put(
        "/me/profile",
        authenticate,
        requireRole("student"),
        async (req, res) => {
          const { phone, address } = req.body;
          if (phone !== undefined && !/^.{7,30}$/.test(phone)) {
            return res.status(400).json({ message: "Invalid phone number" });
          }
          if (address !== undefined && String(address).trim().length < 3) {
            return res.status(400).json({ message: "Address is too short" });
          }
          try {
            const result = await pool.query(
              `UPDATE users
               SET phone = COALESCE($1, phone), address = COALESCE($2, address)
               WHERE id = $3
               RETURNING phone, address`,
              [phone, address, req.user.id]
            );
            return res.json(result.rows[0]);
          } catch (error) {
            return res.status(500).json({ message: "Error updating profile" });
          }
        }
      );

      router.get(
        "/available-sections",
        authenticate,
        requireRole("student"),
        async (req, res) => {
          try {
            const student = await getStudentByUser(req.user.id);
            if (!student) return res.status(404).json({ message: "Student profile not found" });

            const result = await pool.query(
              `SELECT sec.id, sec.term_id, sec.section_number, sec.days, sec.start_time, sec.end_time, sec.room,
                      sec.capacity, c.id AS course_id, c.code, c.name, c.credits,
                      u.full_name AS instructor_name, t.name AS term_name,
                      COUNT(e.id) FILTER (
                        WHERE e.status = 'enrolled'
                          AND e.is_active = true
                          AND e.deleted_at IS NULL
                      ) AS enrolled_count,
                      EXISTS (
                        SELECT 1 FROM enrollments registered
                        WHERE registered.student_id = $1 AND registered.section_id = sec.id
                          AND registered.status = 'enrolled'
                          AND registered.is_active = true
                          AND registered.deleted_at IS NULL
                      ) AS is_registered
               FROM sections sec
               JOIN courses c ON c.id = sec.course_id
               JOIN terms t ON t.id = sec.term_id
               LEFT JOIN instructors i ON i.id = sec.instructor_id
               LEFT JOIN users u ON u.id = i.user_id
               LEFT JOIN enrollments e ON e.section_id = sec.id
               WHERE sec.is_active = true
                 AND sec.deleted_at IS NULL
                 AND c.is_active = true
                 AND c.deleted_at IS NULL
                 AND t.is_active = true
                 AND t.deleted_at IS NULL
               GROUP BY sec.id, c.id, u.full_name, t.name
               ORDER BY c.code, sec.section_number`,
              [student.id]
            );

            const currentSections = await pool.query(
              `SELECT e.term_id, sec.days, sec.start_time, sec.end_time
               FROM enrollments e
               JOIN sections sec ON sec.id = e.section_id
               WHERE e.student_id = $1
                 AND e.status = 'enrolled'
                 AND e.is_active = true
                 AND e.deleted_at IS NULL
                 AND sec.is_active = true
                 AND sec.deleted_at IS NULL`,
              [student.id]
            );

            const available = [];
            for (const section of result.rows) {
              const unmet = await getUnmetPrerequisites(
                pool,
                student.id,
                section.course_id
              );
              const hasScheduleConflict = currentSections.rows.some(existing =>
                String(existing.term_id) === String(section.term_id) &&
                hasTimeConflict(section, existing)
              );
              available.push({
                ...section,
                unmet_prerequisites: unmet,
                can_register:
                  unmet.length === 0 &&
                  Number(section.enrolled_count) < Number(section.capacity) &&
                  !section.is_registered &&
                  !hasScheduleConflict
              });
            }
            return res.json(available);
          } catch (error) {
            return res.status(500).json({ message: "Error fetching available sections" });
          }
        }
      );

      router.get(
        "/me/gpa",
        authenticate,
        requireRole("student", "admin"),
        async (req, res) => {
          try {
            const student = await getStudentByUser(req.user.id);
            if (!student) return res.status(404).json({ message: "Student profile not found" });
            const result = await pool.query(
              `SELECT t.id AS term_id, t.name AS term_name,
                      COALESCE(
                        SUM(g.grade_points * c.credits) / NULLIF(SUM(c.credits), 0),
                        0
                      ) AS term_gpa
               FROM enrollments e
               JOIN sections sec ON sec.id = e.section_id
               JOIN courses c ON c.id = sec.course_id
               JOIN terms t ON t.id = e.term_id
               JOIN grades g ON g.enrollment_id = e.id
               WHERE e.student_id = $1
                 AND g.workflow_status = 'published'
               GROUP BY t.id, t.name
               ORDER BY t.start_date`,
              [student.id]
            );
            const cgpaResult = await pool.query(
              `SELECT COALESCE(
                        SUM(g.grade_points * c.credits) / NULLIF(SUM(c.credits), 0),
                        0
                      ) AS cgpa
               FROM enrollments e
               JOIN sections sec ON sec.id = e.section_id
               JOIN courses c ON c.id = sec.course_id
               JOIN grades g ON g.enrollment_id = e.id
               WHERE e.student_id = $1
                 AND g.workflow_status = 'published'`,
              [student.id]
            );
            const activeTerm = await pool.query(
              "SELECT id, name FROM terms WHERE is_active = TRUE LIMIT 1"
            );
            const active = result.rows.find(row => row.term_id === activeTerm.rows[0]?.id);
            return res.json({
              current_gpa: Number(cgpaResult.rows[0].cgpa),
              cgpa: Number(cgpaResult.rows[0].cgpa),
              term_gpa: Number(active?.term_gpa || 0),
              terms: result.rows
            });
          } catch (error) {
            return res.status(500).json({ message: "Error calculating GPA" });
          }
        }
      );
      return result.rows.length
        ? res.status(200).json(result.rows)
        : res.status(404).json({ message: "Student not found" });
    } catch (error) {
      return res.status(400).json({ message: "Error showing profile data" });
    }
  }
);

router.get(
  "/grades/:id",
  authenticate,
  requireRole("student", "admin", "instructor"),
  studentOwnsProfile,
  async (req, res) => {
    try {
      const instructorScope = instructorEnrollmentScope(req);
      const result = await pool.query(
        `SELECT g.id, u.full_name AS student_name, c.name AS course_name,
                g.midterm, g.final, g.total, g.status
         FROM grades g
         JOIN enrollments e ON e.id = g.enrollment_id
         JOIN students s ON s.id = e.student_id
         JOIN users u ON u.id = s.user_id
         JOIN sections sec ON sec.id = e.section_id
         JOIN courses c ON c.id = sec.course_id
         WHERE s.id = $1
           ${instructorScope.clause}
         ORDER BY c.code`,
        instructorScope.values
      );
      return res.status(200).json(result.rows);
    } catch (error) {
      return res.status(400).json({ message: "Error retrieving grades" });
    }
  }
);

router.get(
  "/courses-student/:id",
  authenticate,
  requireRole("student", "admin", "instructor"),
  studentOwnsProfile,
  async (req, res) => {
    try {
      const instructorScope = instructorEnrollmentScope(req);
      const result = await pool.query(
        `SELECT e.id AS enrollment_id,
                c.id, c.name, c.code, c.credits, d.name AS department,
                sec.section_number, sec.days, sec.start_time, sec.end_time, sec.room,
                t.name AS term_name, u.full_name AS instructor_name
         FROM enrollments e
         JOIN sections sec ON sec.id = e.section_id
         JOIN courses c ON c.id = sec.course_id
         JOIN departments d ON d.id = c.department_id
         JOIN terms t ON t.id = e.term_id
         LEFT JOIN instructors i ON i.id = sec.instructor_id
         LEFT JOIN users u ON u.id = i.user_id
         WHERE e.student_id = $1
           ${instructorScope.clause}
           ${instructorScope.isInstructor ? "" : `AND e.status = 'enrolled'
           AND e.is_active = true
           AND e.deleted_at IS NULL`}
           AND t.is_active = true
         ORDER BY c.code, sec.section_number`,
        instructorScope.values
      );
      return res.status(200).json(result.rows.map(course => ({
        ...course,
        days: formatDays(course.days)
      })));
    } catch (error) {
      return res.status(400).json({ message: "Error fetching student courses" });
    }
  }
);

module.exports = router;
