const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const jwt = require("jsonwebtoken");
const test = require("node:test");

process.env.JWT_SECRET = "access-grade-workflow-test-secret";

const { pool } = require("../src/config/db");
const studentRoutes = require("../src/routes/StudentRoutes");
const instructorRoutes = require("../src/routes/instructorRoutes");
const adminRoutes = require("../src/routes/adminRoutes");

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

test("instructor cannot read a student outside active assigned sections", async () => {
  let queries = 0;
  await withPoolMocks({
    query: async () => {
      queries += 1;
      return { rows: [] };
    }
  }, async () => {
    const response = await request({
      router: studentRoutes,
      mountPath: "/api/student",
      path: "/grades/student-2",
      role: "Instructor",
      userId: "instructor-1"
    });
    assert.equal(response.status, 403);
    assert.equal(queries, 1);
  });
});

test("student cannot use another student's ID", async () => {
  await withPoolMocks({
    query: async () => ({ rows: [{ id: "student-1" }] })
  }, async () => {
    const response = await request({
      router: studentRoutes,
      mountPath: "/api/student",
      path: "/grades/student-2",
      role: "student",
      userId: "student-user-1"
    });
    assert.equal(response.status, 403);
  });
});

test("instructor reads only grades from their active assigned sections", async () => {
  const queries = [];
  await withPoolMocks({
    query: async (sql, values) => {
      queries.push({ sql, values });
      if (sql.includes("SELECT 1") && sql.includes("JOIN enrollments e")) {
        return { rows: [{ "?column?": 1 }] };
      }
      return { rows: [{ course_name: "Assigned course" }] };
    }
  }, async () => {
    for (const path of ["/grades/student-2", "/courses-student/student-2"]) {
      const response = await request({
        router: studentRoutes,
        mountPath: "/api/student",
        path,
        role: "Instructor",
        userId: "instructor-1"
      });
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.map(row => row.course_name), ["Assigned course"]);
    }
    for (const query of queries.filter(query => !query.sql.includes("SELECT 1"))) {
      assert.match(query.sql, /e\.status = 'enrolled'/);
      assert.match(query.sql, /e\.is_active = true/);
      assert.match(query.sql, /sec\.instructor_id/);
      assert.deepEqual(query.values, ["student-2", "instructor-1"]);
    }
  });
});

test("instructor cannot update grades in another instructor's section", async () => {
  for (const path of ["/grades/grade-1", "/enrollments/enrollment-1/grade"]) {
    await withPoolMocks({
      connect: async () => fakeClient(async (sql) => {
        if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
        if (sql.includes("SELECT g.*")) {
          return { rows: [{
            id: "grade-1",
            workflow_status: "draft",
            instructor_user_id: "different-instructor"
          }] };
        }
        if (sql.includes("SELECT e.id, g.id AS grade_id")) return { rows: [] };
        throw new Error(`Unexpected query: ${sql}`);
      })
    }, async () => {
      const response = await request({
        router: instructorRoutes,
        mountPath: "/api/instructor",
        path,
        method: "PUT",
        role: "instructor",
        userId: "instructor-1",
        body: { midterm: 20, final: 30 }
      });
      assert.equal(response.status, 403);
    });
  }
});

test("instructor grade routes reject locked and published grades", async () => {
  for (const workflowStatus of ["locked", "published"]) {
    for (const path of ["/grades/grade-1", "/enrollments/enrollment-1/grade"]) {
      await withPoolMocks({
        connect: async () => fakeClient(async (sql) => {
          if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
          if (sql.includes("SELECT g.*")) {
            return { rows: [{
              id: "grade-1",
              workflow_status: workflowStatus,
              instructor_user_id: "instructor-1"
            }] };
          }
          if (sql.includes("SELECT e.id, g.id AS grade_id")) {
            return { rows: [{
              id: "enrollment-1",
              workflow_status: workflowStatus,
              instructor_user_id: "instructor-1"
            }] };
          }
          throw new Error(`Unexpected query: ${sql}`);
        })
      }, async () => {
        const response = await request({
          router: instructorRoutes,
          mountPath: "/api/instructor",
          path,
          method: "PUT",
          role: "instructor",
          userId: "instructor-1",
          body: { midterm: 20, final: 30 }
        });
        assert.equal(response.status, 409);
      });
    }
  }
});

test("admin grade create and update routes reject edits to published grades", async () => {
  await withPoolMocks({
    query: async (sql) => {
      if (sql.includes("SELECT e.id, g.workflow_status")) {
        return { rows: [{ id: "enrollment-1", workflow_status: "published" }] };
      }
      if (sql.includes("SELECT workflow_status FROM grades")) {
        return { rows: [{ workflow_status: "published" }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const createResponse = await request({
      router: adminRoutes,
      mountPath: "/api/admin",
      path: "/grade",
      method: "POST",
      role: "admin",
      userId: "admin-1",
      body: { student_id: "student-1", course_id: "course-1", midterm: 20, final: 30 }
    });
    const updateResponse = await request({
      router: adminRoutes,
      mountPath: "/api/admin",
      path: "/grade/grade-1",
      method: "PUT",
      role: "admin",
      userId: "admin-1",
      body: { midterm: 20, final: 30 }
    });
    assert.equal(createResponse.status, 409);
    assert.equal(updateResponse.status, 409);
  });
});

test("only an administrator can reopen a published grade and the reason is audited", async () => {
  let auditValues;
  await withPoolMocks({
    connect: async () => fakeClient(async (sql, values) => {
      if (sql === "BEGIN" || sql === "COMMIT") return { rows: [] };
      if (sql === "ROLLBACK") return { rows: [] };
      if (sql.includes("SELECT id, workflow_status FROM grades")) {
        return { rows: [{ id: "grade-1", workflow_status: "published" }] };
      }
      if (sql.includes("UPDATE grades")) {
        return { rows: [{ id: "grade-1", workflow_status: "draft" }] };
      }
      if (sql.includes("INSERT INTO audit_logs")) {
        auditValues = values;
        return { rows: [] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    })
  }, async () => {
    const missingReasonResponse = await request({
      router: adminRoutes,
      mountPath: "/api/admin",
      path: "/grade/grade-1/reopen",
      method: "POST",
      role: "admin",
      userId: "admin-1",
      body: {}
    });
    assert.equal(missingReasonResponse.status, 400);

    const instructorResponse = await request({
      router: adminRoutes,
      mountPath: "/api/admin",
      path: "/grade/grade-1/reopen",
      method: "POST",
      role: "instructor",
      userId: "instructor-1",
      body: { reason: "Correcting a published grade" }
    });
    assert.equal(instructorResponse.status, 403);

    const adminResponse = await request({
      router: adminRoutes,
      mountPath: "/api/admin",
      path: "/grade/grade-1/reopen",
      method: "POST",
      role: "admin",
      userId: "admin-1",
      body: { reason: "Correcting a published grade" }
    });
    assert.equal(adminResponse.status, 200);
    assert.equal(adminResponse.body.grade.workflow_status, "draft");
    assert.equal(JSON.parse(auditValues[3]).reason, "Correcting a published grade");
  });
});
