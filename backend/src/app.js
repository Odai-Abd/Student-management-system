const express = require("express");
const cors = require("cors");
const cookie = require("cookie-parser");

const agentRoutes = require("./ai/routes");
const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/adminRoutes");
const studentRoutes = require("./routes/StudentRoutes");
const academicAdminRoutes = require("./routes/academicAdminRoutes");
const instructorRoutes = require("./routes/instructorRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed by CORS"));
  },
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookie());

app.use("/api/agent", agentRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/admin/academic", academicAdminRoutes);
app.use("/api/instructor", instructorRoutes);
app.use("/api/attendance", attendanceRoutes);

app.post("/api/logout", (req, res) => {
  const isProduction = process.env.NODE_ENV === "production";
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/"
  };
  res.clearCookie("jwt_token", cookieOptions);
  res.clearCookie("token", cookieOptions);
  return res.status(200).json({ message: "تم تسجيل الخروج بنجاح" });
});

module.exports = app;