const express = require("express");
const bcryptjs = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { pool } = require("../config/db");
const { authenticate } = require("../middleware/middleware");

const router = express.Router();

const isProduction = process.env.NODE_ENV === "production";
const jwtCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  maxAge: 60 * 60 * 1000,
  path: "/"
};

const getSessionUser = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, email, role, status
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: "Session user not found" });
    }

    const user = result.rows[0];
    let studentId = null;
    if (String(user.role || "").trim().toLowerCase() === "student") {
      const studentResult = await pool.query(
        "SELECT id FROM students WHERE user_id = $1",
        [user.id]
      );
      studentId = studentResult.rows[0]?.id || null;
    }

    return res.status(200).json({
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: String(user.role || "").trim().toLowerCase(),
        student_id: studentId,
        status: user.status
      }
    });
  } catch (error) {
    console.error("AUTH_ME_ERROR:", error);
    return res.status(500).json({ message: "Database error" });
  }
};

router.get("/me", authenticate, getSessionUser);
router.get("/profile", authenticate, getSessionUser);

router.get("/me/profile", authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, email, phone, address, role, status, created_at
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ message: "الحساب غير موجود" });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error("AUTH_PROFILE_READ_ERROR:", error);
    return res.status(500).json({ message: "تعذر تحميل بيانات الحساب" });
  }
});

router.put("/me/profile", authenticate, async (req, res) => {
  const body = req.body || {};
  const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";

  if (fullName.length < 3) {
    return res.status(400).json({ message: "الاسم يجب أن يكون 3 أحرف على الأقل" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: "البريد الإلكتروني غير صحيح" });
  }
  if (phone.length > 32 || address.length > 255) {
    return res.status(400).json({ message: "رقم الهاتف أو العنوان أطول من الحد المسموح" });
  }

  try {
    const result = await pool.query(
      `UPDATE users
       SET full_name = $1, email = $2, phone = $3, address = $4
       WHERE id = $5
       RETURNING id, full_name, email, phone, address, role, status, created_at`,
      [fullName, email, phone || null, address || null, req.user.id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ message: "الحساب غير موجود" });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ message: "البريد الإلكتروني مستخدم بالفعل" });
    }
    console.error("AUTH_PROFILE_UPDATE_ERROR:", error);
    return res.status(500).json({ message: "تعذر تحديث بيانات الحساب" });
  }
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
      return res.status(401).json({ message: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    }

    const user = result.rows[0];
    if (user.status !== "active") {
      return res.status(403).json({ message: "Account is not active" });
    }

    const isMatch = typeof password === "string"
      ? await bcryptjs.compare(password, user.password_hash)
      : false;
    if (!isMatch) {
      return res.status(401).json({ message: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
    }

    let studentId = null;
    const normalizedRole = String(user.role || "").trim().toLowerCase();
    if (normalizedRole === "student") {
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
      { id: user.id, email: user.email, role: normalizedRole },
      jwtSecret,
      { expiresIn: "1h" }
    );

    res.cookie("jwt_token", token, jwtCookieOptions);

    return res.json({
      message: "Login successful",
      role: normalizedRole,
      student_id: studentId,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: normalizedRole,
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
    return res.status(500).json({ message: "تعذر تسجيل الدخول بسبب خطأ في الخادم" });
  }
});

const logout = (req, res) => {
  res.clearCookie("jwt_token", jwtCookieOptions);
  res.clearCookie("token", jwtCookieOptions);
  return res.status(200).json({ message: "تم تسجيل الخروج بنجاح" });
};

router.post("/logout", logout);

module.exports = router;