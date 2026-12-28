const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const jwt = require("jsonwebtoken");
const test = require("node:test");

process.env.JWT_SECRET = "registration-scheduling-test-secret";

const { pool } = require("../src/config/db");
const adminRoutes = require("../src/routes/adminRoutes");
const academicAdminRoutes = require("../src/routes/academicAdminRoutes");
const studentRoutes = require("../src/routes/StudentRoutes");
const { hasTimeConflict } = require("../src/utils/scheduleDays");
const { findSectionScheduleConflict, validateSectionTimeRange } = require("../src/utils/scheduleRules");
const { getUnmetPrerequisites } = require("../src/utils/prerequisites");

const withPoolMocks = async (mocks, run) => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  if (mocks.query) pool.query = mocks.query;
  if (mocks.connect) pool.connect = mocks.connect;
  try {
    await run();
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  }
};

const request = async ({ router, mountPath, path, method = "GET", role, userId, body }) => {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const token = jwt.sign({ id: userId, role }, process.env.JWT_SECRET);
    const response = await fetch(`http://127.0.0.1:${server.address().port}${mountPath}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
};

const fakeClient = (queryHandler) => ({
  query: queryHandler,
  release() {}
});

const sectionBody = (overrides = {}) => ({
  course_id: "course-2",
  term_id: "term-1",
  instructor_id: "instructor-1",
  section_number: "ODU-02",
  days: "Sun Tue",
  start_time: "08:00",
  end_time: "09:15",
  room: "IT-02",
  capacity: 30,
  ...overrides
});

const existingSection = (overrides = {}) => ({
  id: "section-existing",
  course_id: "course-1",
  section_number: "ODU-01",
  instructor_id: "instructor-1",
  room: "IT-01",
  days: "Sun Tue",
  start_time: "08:30:00",
  end_time: "09:30:00",
  ...overrides
});

test("section schedule conflicts detect the instructor", async () => {
  const message = await findSectionScheduleConflict({
    query: async () => ({ rows: [existingSection()] })
  }, sectionBody());
  assert.match(message, /المدرّس/);
});

test("section schedule conflicts detect the same room", async () => {
  const message = await findSectionScheduleConflict({
    query: async () => ({
      rows: [existingSection({ instructor_id: "instructor-2", room: " it-02 " })]
    })
  }, sectionBody());
  assert.match(message, /القاعة/);
});

test("section time validation rejects invalid, partial, and reversed ranges", () => {
  assert.ok(validateSectionTimeRange({ start_time: "08:00", end_time: "08:00" }));
  assert.ok(validateSectionTimeRange({ start_time: "08:00", end_time: "07:59" }));
  assert.ok(validateSectionTimeRange({ start_time: "invalid", end_time: "invalid" }));
  assert.ok(validateSectionTimeRange({ start_time: "08:00", end_time: null }));
  assert.equal(validateSectionTimeRange({ start_time: "08:00", end_time: "09:15" }), null);
});

test("time overlap compares database and form time formats consistently", () => {
  const section = { days: "Sun Tue", start_time: "08:00", end_time: "09:15" };
  assert.equal(hasTimeConflict(section, {
    days: "Sun Tue",
    start_time: "09:15:00",
    end_time: "10:00:00"
  }), false);
  assert.equal(hasTimeConflict(section, {
    days: "Sun Tue",
    start_time: "09:14:00",
    end_time: "10:00:00"
  }), true);
});

test("section creation rejects overlapping instructor and room bookings", async () => {
  for (const conflictSection of [
    existingSection(),
    existingSection({ instructor_id: "instructor-2", room: "IT-02" })
  ]) {
    await withPoolMocks({
      connect: async () => fakeClient(async (sql) => {
        if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
        if (sql.includes("FROM courses")) {
          return { rows: [{ id: "course-2", department_id: "department-1" }] };
        }
        if (sql.includes("FROM terms")) return { rows: [{ id: "term-1" }] };
        if (sql.includes("FROM instructors")) return { rows: [{ id: "instructor-1" }] };
        if (sql.includes("FROM sections")) return { rows: [conflictSection] };
        throw new Error(`Unexpected query: ${sql}`);
      })
    }, async () => {
      const response = await request({
        router: academicAdminRoutes,
        mountPath: "/api/admin/academic",
        path: "/sections",
        method: "POST",
        role: "registrar",
        userId: "registrar-1",
        body: sectionBody()
      });
      assert.equal(response.status, 409);
    });
  }
});

test("section update validates merged start and end times", async () => {
  await withPoolMocks({
    connect: async () => fakeClient(async (sql) => {
      if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
      if (sql.includes("SELECT * FROM sections")) {
        return { rows: [{
          ...sectionBody(),
          id: "section-1",
          start_time: "08:00:00",
          end_time: "09:00:00"
        }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    })
  }, async () => {
    const response = await request({
      router: academicAdminRoutes,
      mountPath: "/api/admin/academic",
      path: "/sections/section-1",
      method: "PUT",
      role: "registrar",
      userId: "registrar-1",
      body: { start_time: "10:00" }
    });
    assert.equal(response.status, 400);
  });
});

test("section update rejects overlapping instructor and room bookings", async () => {
  for (const conflictSection of [
    existingSection(),
    existingSection({ instructor_id: "instructor-2", room: "IT-02" })
  ]) {
    let updated = false;
    await withPoolMocks({
      connect: async () => fakeClient(async (sql) => {
        if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
        if (sql.includes("SELECT * FROM sections")) {
          return { rows: [{
            ...sectionBody(),
            id: "section-current",
            start_time: "08:00:00",
            end_time: "09:15:00"
          }] };
        }
        if (sql.includes("FROM terms")) return { rows: [{ id: "term-1" }] };
        if (sql.includes("FROM sections")) return { rows: [conflictSection] };
        if (sql.includes("UPDATE sections")) updated = true;
        throw new Error(`Unexpected query: ${sql}`);
      })
    }, async () => {
      const response = await request({
        router: academicAdminRoutes,
        mountPath: "/api/admin/academic",
        path: "/sections/section-current",
        method: "PUT",
        role: "registrar",
        userId: "registrar-1",
        body: { room: "IT-02" }
      });
      assert.equal(response.status, 409);
      assert.equal(updated, false);
    });
  }
});

test("section creation rejects an invalid time range before database writes", async () => {
  await withPoolMocks({
    connect: async () => {
      throw new Error("Database should not be reached for invalid time");
    }
  }, async () => {
    const response = await request({
      router: academicAdminRoutes,
      mountPath: "/api/admin/academic",
      path: "/sections",
      method: "POST",
      role: "registrar",
      userId: "registrar-1",
      body: sectionBody({ end_time: "08:00" })
    });
    assert.equal(response.status, 400);
  });
});

test("unmet prerequisites require a published passing grade and active enrollment", async () => {
  let queryText;
  const unmet = await getUnmetPrerequisites({
    query: async (sql, values) => {
      queryText = sql;
      assert.deepEqual(values, ["course-2", "student-1"]);
      return { rows: [{ code: "IT-CS-C01" }] };
    }
  }, "student-1", "course-2");

  assert.deepEqual(unmet, ["IT-CS-C01"]);
  assert.match(queryText, /g\.workflow_status = 'published'/);
  assert.match(queryText, /e\.is_active = true/);
  assert.match(queryText, /e\.deleted_at IS NULL/);
});

test("registration endpoint rejects missing prerequisite completion", async () => {
  let enrollmentInserted = false;
  await withPoolMocks({
    connect: async () => fakeClient(async (sql) => {
      if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
      if (sql.includes("FROM students")) return { rows: [{ id: "student-1" }] };
      if (sql.includes("SELECT sec.id, sec.course_id")) {
        return { rows: [{
          id: "section-2",
          course_id: "course-2",
          capacity: 30,
          term_id: "term-1",
          days: "Sun Tue",
          start_time: "10:00:00",
          end_time: "11:00:00"
        }] };
      }
      if (sql.includes("SELECT e.id") && sql.includes("existing_section")) return { rows: [] };
      if (sql.includes("FROM course_prerequisites cp")) return { rows: [{ code: "IT-CS-C01" }] };
      if (sql.includes("INSERT INTO enrollments")) enrollmentInserted = true;
      throw new Error(`Unexpected query: ${sql}`);
    })
  }, async () => {
    const response = await request({
      router: adminRoutes,
      mountPath: "/api/admin",
      path: "/student-course",
      method: "POST",
      role: "registrar",
      userId: "registrar-1",
      body: { student_id: "student-1", section_id: "section-2" }
    });
    assert.equal(response.status, 409);
    assert.deepEqual(response.body.unmet_prerequisites, ["IT-CS-C01"]);
    assert.equal(enrollmentInserted, false);
  });
});

test("available sections mark time conflicts as not registerable", async () => {
  const queries = [];
  await withPoolMocks({
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes("FROM students s") && sql.includes("JOIN users u")) {
        return { rows: [{ id: "student-1" }] };
      }
      if (sql.includes("SELECT id, major_id")) {
        return { rows: [{ id: "student-1" }] };
      }
      if (sql.includes("COUNT(e.id) FILTER")) {
        return { rows: [{
          id: "section-2",
          term_id: "term-1",
          course_id: "course-2",
          capacity: 30,
          enrolled_count: "2",
          is_registered: false,
          days: "Sun Tue",
          start_time: "08:00:00",
          end_time: "09:15:00"
        }] };
      }
      if (sql.includes("SELECT e.term_id")) {
        return { rows: [{
          term_id: "term-1",
          days: "Sun Tue",
          start_time: "08:30:00",
          end_time: "09:30:00"
        }] };
      }
      if (sql.includes("FROM course_prerequisites cp")) return { rows: [] };
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const profileResponse = await request({
      router: studentRoutes,
      mountPath: "/api/student",
      path: "/profile/student-1",
      role: "admin",
      userId: "admin-1"
    });
    assert.equal(profileResponse.status, 200);

    const availableResponse = await request({
      router: studentRoutes,
      mountPath: "/api/student",
      path: "/available-sections",
      role: "student",
      userId: "student-user-1"
    });
    assert.equal(availableResponse.status, 200);
    assert.equal(availableResponse.body[0].can_register, false);
    const availableQuery = queries.find(sql => sql.includes("COUNT(e.id) FILTER"));
    assert.match(availableQuery, /sec\.term_id/);
    assert.match(availableQuery, /e\.is_active = true/);
  });
});

test("GPA and CGPA exclude unpublished grades", async () => {
  const queries = [];
  await withPoolMocks({
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes("SELECT id, major_id")) return { rows: [{ id: "student-1" }] };
      if (sql.includes("AS term_gpa")) return { rows: [{ term_id: "term-1", term_gpa: "3.5" }] };
      if (sql.includes("AS cgpa")) return { rows: [{ cgpa: "3.5" }] };
      if (sql.includes("SELECT id, name FROM terms")) return { rows: [{ id: "term-1", name: "Term" }] };
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const response = await request({
      router: studentRoutes,
      mountPath: "/api/student",
      path: "/me/gpa",
      role: "student",
      userId: "student-user-1"
    });
    assert.equal(response.status, 200);
    const gpaQueries = queries.filter(sql => sql.includes("SUM(g.grade_points"));
    assert.equal(gpaQueries.length, 2);
    for (const sql of gpaQueries) {
      assert.match(sql, /g\.workflow_status = 'published'/);
    }
  });
});
