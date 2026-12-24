const express = require("express");
const bcryptjs = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { pool } = require("../config/db");
const { authenticate } = require("../middleware/middleware");

const router = express.Router();

router.get("/me", authenticate, (req, res) => {
  return res.status(200).json({
    id: req.user.id,
    email: req.user.email,
    role: String(req.user.role || "").trim().toLowerCase()
  });
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  try {
    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, role, phone, address, status
       FROM users
       WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    const user = result.rows[0];
    if (user.status !== "active") {
      return res.status(403).json({ message: "Account is not active" });
    }

    const isMatch = typeof password === "string"
      ? await bcryptjs.compare(password, user.password_hash)
      : false;
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    let studentId = null;
    if (user.role === "student") {
      const studentResult = await pool.query(
        "SELECT id FROM students WHERE user_id = $1",
        [user.id]
      );
      studentId = studentResult.rows[0]?.id || null;
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error("AUTH_LOGIN_ERROR: JWT_SECRET is missing in environment");
      return res.status(500).json({ message: "Server configuration error" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      jwtSecret,
      { expiresIn: "1h" }
    );

    res.cookie("jwt_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 60 * 60 * 1000,
      path: "/"
    });

    return res.json({
      message: "Login successful",
      role: user.role,
      student_id: studentId,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        address: user.address,
        status: user.status
      }
    });
  } catch (error) {
    console.error("AUTH_LOGIN_ERROR:", {
      message: error.message,
      code: error.code,
      detail: error.detail,
      stack: error.stack,
    });
    return res.status(500).json({ message: "Database error" });
  }
});

const logout = (req, res) => {
  res.clearCookie("jwt_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/"
  });
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/"
  });
  return res.status(200).json({ message: "تم تسجيل الخروج بنجاح" });
};

router.post("/logout", logout);

module.exports = router;