const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const express = require("express");
const jwt = require("jsonwebtoken");
const test = require("node:test");

process.env.JWT_SECRET = "attendance-integrity-test-secret";

const { pool } = require("../src/config/db");
const attendanceRoutes = require("../src/routes/attendanceRoutes");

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

const request = async ({ path: requestPath, method = "POST", role = "admin", userId = "admin-1", body }) => {
  const app = express();
  app.use(express.json());
  app.use("/api/attendance", attendanceRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const token = jwt.sign({ id: userId, role }, process.env.JWT_SECRET);
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/attendance${requestPath}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      }
    );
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

const offsetDate = (date, offset) => {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + offset);
  return result.toISOString().slice(0, 10);
};

const mockSection = { id: "section-1", term_id: "term-1" };
const migrationPath = path.join(__dirname, "..", "migrations", "006_attendance_and_grade_integrity.sql");

test("attendance sessions reject future dates", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const future = offsetDate(today, 2);
  let inserted = false;

  await withPoolMocks({
    query: async (sql) => {
      if (sql.includes("SELECT * FROM sections")) return { rows: [mockSection] };
      if (sql.includes("TO_CHAR(t.start_date")) {
        return { rows: [{
          start_date: offsetDate(today, -10),
          end_date: offsetDate(today, 10),
          today
        }] };
      }
      if (sql.includes("INSERT INTO attendance_sessions")) inserted = true;
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const response = await request({
      path: "/sections/section-1/sessions",
      body: { session_date: future }
    });
    assert.equal(response.status, 400);
    assert.match(response.body.message, /مستقبلي/);
    assert.equal(inserted, false);
  });
});

test("attendance sessions reject malformed calendar dates", async () => {
  await withPoolMocks({
    query: async (sql) => {
      if (sql.includes("SELECT * FROM sections")) return { rows: [mockSection] };
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const response = await request({
      path: "/sections/section-1/sessions",
      body: { session_date: "2026-02-30" }
    });
    assert.equal(response.status, 400);
    assert.match(response.body.message, /YYYY-MM-DD/);
  });
});

test("attendance sessions reject dates outside the term range", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const beforeTerm = offsetDate(today, -30);

  await withPoolMocks({
    query: async (sql) => {
      if (sql.includes("SELECT * FROM sections")) return { rows: [mockSection] };
      if (sql.includes("TO_CHAR(t.start_date")) {
        return { rows: [{
          start_date: offsetDate(today, -7),
          end_date: offsetDate(today, 10),
          today
        }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const response = await request({
      path: "/sections/section-1/sessions",
      body: { session_date: beforeTerm }
    });
    assert.equal(response.status, 400);
    assert.match(response.body.message, /خارج نطاق الفصل/);
  });
});

test("attendance sessions fail clearly when term dates are unavailable", async () => {
  const today = new Date().toISOString().slice(0, 10);
  await withPoolMocks({
    query: async (sql) => {
      if (sql.includes("SELECT * FROM sections")) return { rows: [mockSection] };
      if (sql.includes("TO_CHAR(t.start_date")) {
        return { rows: [{ start_date: null, end_date: null, today }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const response = await request({
      path: "/sections/section-1/sessions",
      body: { session_date: today }
    });
    assert.equal(response.status, 409);
    assert.match(response.body.message, /نطاق تواريخ الفصل/);
  });
});

test("valid attendance session date is saved without changing the response shape", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const savedSession = { id: "session-1", section_id: "section-1", session_date: today };
  let inserted = false;

  await withPoolMocks({
    query: async (sql) => {
      if (sql.includes("SELECT * FROM sections")) return { rows: [mockSection] };
      if (sql.includes("TO_CHAR(t.start_date")) {
        return { rows: [{
          start_date: offsetDate(today, -10),
          end_date: offsetDate(today, 10),
          today
        }] };
      }
      if (sql.includes("INSERT INTO attendance_sessions")) {
        inserted = true;
        return { rows: [savedSession] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }
  }, async () => {
    const response = await request({
      path: "/sections/section-1/sessions",
      body: { session_date: today }
    });
    assert.equal(response.status, 201);
    assert.deepEqual(response.body, savedSession);
    assert.equal(inserted, true);
  });
});

test("attendance records require an active, non-archived enrollment", async () => {
  let enrollmentQuery;
  let recordInserted = false;
  await withPoolMocks({
    query: async (sql) => {
      if (sql.includes("SELECT * FROM sections")) return { rows: [mockSection] };
      throw new Error(`Unexpected pool query: ${sql}`);
    },
    connect: async () => fakeClient(async (sql) => {
      if (sql === "BEGIN" || sql === "ROLLBACK") return { rows: [] };
      if (sql.includes("FROM attendance_sessions")) {
        return { rows: [{ id: "session-1", section_id: "section-1" }] };
      }
      if (sql.includes("FROM enrollments")) {
        enrollmentQuery = sql;
        return { rows: [] };
      }
      if (sql.includes("INSERT INTO attendance_records")) recordInserted = true;
      throw new Error(`Unexpected client query: ${sql}`);
    })
  }, async () => {
    const response = await request({
      path: "/sessions/session-1/records",
      body: { records: [{ student_id: "student-1", status: "present" }] }
    });
    assert.equal(response.status, 403);
    assert.match(enrollmentQuery, /status = 'enrolled'/);
    assert.match(enrollmentQuery, /is_active = true/);
    assert.match(enrollmentQuery, /deleted_at IS NULL/);
    assert.equal(recordInserted, false);
  });
});

test("integrity migration includes idempotent NOT VALID checks and restrictive history FKs", () => {
  const migration = fs.readFileSync(migrationPath, "utf8");
  const expectedConstraints = [
    "grades_midterm_range_006_check",
    "grades_final_range_006_check",
    "grades_total_range_006_check",
    "grades_grade_points_range_006_check",
    "sections_time_range_006_check",
    "grades_enrollment_delete_restrict_006",
    "attendance_session_section_delete_restrict_006",
    "attendance_record_session_delete_restrict_006",
    "attendance_record_student_delete_restrict_006"
  ];

  assert.match(migration.trimStart(), /^BEGIN;/);
  assert.match(migration.trimEnd(), /COMMIT;$/);
  assert.equal((migration.match(/END;\s*\$\$;/g) || []).length, 2);
  assert.match(migration, /NOT VALID/);
  assert.match(migration, /ON DELETE RESTRICT NOT VALID/);
  for (const constraint of expectedConstraints) {
    assert.ok(migration.includes(constraint), `Missing migration constraint ${constraint}`);
  }
  assert.doesNotMatch(migration, /\bDELETE\s+FROM\b/i);
});
