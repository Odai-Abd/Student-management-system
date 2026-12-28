const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const bcryptjs = require("bcryptjs");
const test = require("node:test");

process.env.JWT_SECRET = "auth-login-test-secret";

const { pool } = require("../src/config/db");
const authRoutes = require("../src/routes/auth");

test("login normalizes email, verifies bcrypt hashes, and returns clear auth errors", async () => {
  const originalQuery = pool.query;
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const loginUrl = `http://127.0.0.1:${server.address().port}/api/auth/login`;
  const password = "OD-University-Seed-ChangeMe-2027!";
  const passwordHash = await bcryptjs.hash(password, 4);
  const user = {
    id: "registrar-id",
    full_name: "Demo Registrar",
    email: "demo.registrar@od-university.example",
    password_hash: passwordHash,
    role: "registrar",
    phone: null,
    address: null,
    status: "active"
  };
  let queriedEmail;

  const postLogin = (body) => fetch(loginUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  try {
    pool.query = async (_query, params) => {
      queriedEmail = params[0];
      return { rows: [user] };
    };

    const successResponse = await postLogin({
      email: "  DEMO.REGISTRAR@OD-UNIVERSITY.EXAMPLE ",
      password
    });
    assert.equal(successResponse.status, 200);
    assert.equal(queriedEmail, "demo.registrar@od-university.example");

    const invalidPasswordResponse = await postLogin({
      email: user.email,
      password: "wrong-password"
    });
    assert.equal(invalidPasswordResponse.status, 401);
    assert.match((await invalidPasswordResponse.json()).message, /غير صحيحة/);

    pool.query = async () => ({ rows: [] });
    const missingUserResponse = await postLogin({
      email: "missing@od-university.example",
      password
    });
    assert.equal(missingUserResponse.status, 401);
    assert.match((await missingUserResponse.json()).message, /غير صحيحة/);

    pool.query = async () => {
      throw new Error("database unavailable");
    };
    const serverErrorResponse = await postLogin({ email: user.email, password });
    assert.equal(serverErrorResponse.status, 500);
    assert.match((await serverErrorResponse.json()).message, /خطأ في الخادم/);
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});
