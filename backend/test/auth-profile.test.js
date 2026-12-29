const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const jwt = require("jsonwebtoken");
const test = require("node:test");

process.env.JWT_SECRET = "auth-profile-test-secret";

const { pool } = require("../src/config/db");
const authRoutes = require("../src/routes/auth");

test("authenticated users can read and update only their own profile details", async () => {
  const originalQuery = pool.query;
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const profileUrl = `http://127.0.0.1:${server.address().port}/api/auth/me/profile`;
  const token = jwt.sign({ id: "instructor-id", role: "instructor" }, process.env.JWT_SECRET);
  const profile = {
    id: "instructor-id",
    full_name: "Demo Instructor",
    email: "instructor@example.test",
    phone: null,
    address: null,
    role: "instructor",
    status: "active"
  };
  const request = (method, body) => fetch(profileUrl, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });

  try {
    pool.query = async (_query, params) => {
      assert.deepEqual(params, ["instructor-id"]);
      return { rows: [profile] };
    };

    const readResponse = await request("GET");
    assert.equal(readResponse.status, 200);
    assert.equal((await readResponse.json()).role, "instructor");

    let updateValues;
    pool.query = async (_query, params) => {
      updateValues = params;
      return { rows: [{ ...profile, full_name: params[0], email: params[1], phone: params[2], address: params[3] }] };
    };
    const updateResponse = await request("PUT", {
      full_name: "  Updated Instructor ",
      email: "  UPDATED@EXAMPLE.TEST ",
      phone: "123",
      address: "Campus",
      role: "admin"
    });
    assert.equal(updateResponse.status, 200);
    assert.deepEqual(updateValues, ["Updated Instructor", "updated@example.test", "123", "Campus", "instructor-id"]);
    assert.equal((await updateResponse.json()).role, "instructor");

    const invalidResponse = await request("PUT", {
      full_name: "A",
      email: "not-an-email"
    });
    assert.equal(invalidResponse.status, 400);
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});
