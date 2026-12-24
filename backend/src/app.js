const express = require("express");
const cors = require("cors");
const cookie = require("cookie-parser");

const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/adminRoutes");
const studentRoutes = require("./routes/StudentRoutes");
const academicAdminRoutes = require("./routes/academicAdminRoutes");
const instructorRoutes = require("./routes/instructorRoutes");

const app = express();

const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

app.use(cors({
  origin: clientUrl,
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookie());

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/admin/academic", academicAdminRoutes);
app.use("/api/instructor", instructorRoutes);
app.post("/api/logout", (req, res) => {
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
});

module.exports = app;
