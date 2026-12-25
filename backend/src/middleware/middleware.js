
const jwt = require("jsonwebtoken");

const SUPPORTED_ROLES = ["admin", "registrar", "instructor", "student"];

const authenticate = (req, res, next) => {
  const cookieToken = req.cookies?.jwt_token;
  const authHeader = req.headers.authorization;
  const headerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : undefined;
  const token = cookieToken || headerToken;

  if (!token) {
    return res.status(401).json({ message: "No token provided" });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (error) {
    const message = error.name === "TokenExpiredError"
      ? "Authentication token expired"
      : "Invalid authentication token";
    return res.status(401).json({ message });
  }
};

const requireRole = (...roles) => (req, res, next) => {
  const userRole = String(req.user?.role || "").trim().toLowerCase();
  const allowedRoles = roles
    .map((role) => String(role).trim().toLowerCase())
    .filter((role) => SUPPORTED_ROLES.includes(role));
  if (!req.user || !allowedRoles.includes(userRole)) {
    return res.status(403).json({ message: "Insufficient permissions" });
  }
  return next();
};

const validateUserInput = (req, res, next) => {
  const { full_name, email, address, password, phone } = req.body;

  if (!full_name || !email || !address || !phone) {
    return res.status(400).json({ message: "الرجاء ادخال جميع الخانات" });
  }
  if (full_name.length < 3) {
    return res.status(400).json({ message: "الاسم يجب أن يكون 3 أحرف على الأقل" });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: "البريد الإلكتروني غير صحيح" });
  }
  if (password && password.length < 8) {
    return res.status(400).json({ message: "يجب ان تكون كلمة المرور 8 خانات على الاقل" });
  }
  if (!/^\d{10}$/.test(phone)) {
    return res.status(400).json({ message: "رقم الهاتف يجب أن يتكون من 10 أرقام فقط" });
  }
  if (address.length < 3) {
    return res.status(400).json({ message: "اسم المدينة يجب أن يكون 3 أحرف على الأقل" });
  }
  return next();
};

const validateGrade = (req, res, next) => {
  const midterm = Number(req.body.midterm);
  const final = Number(req.body.final);

  if (req.body.midterm !== undefined && (!Number.isFinite(midterm) || midterm < 0 || midterm > 40)) {
    return res.status(400).json({ message: "درجة الامتحان النصفي يجب أن تكون من 0 إلى 40" });
  }
  if (req.body.final !== undefined && (!Number.isFinite(final) || final < 0 || final > 60)) {
    return res.status(400).json({ message: "درجة الامتحان النهائي يجب أن تكون من 0 إلى 60" });
  }
  if ((req.body.midterm !== undefined || req.body.final !== undefined) &&
      (!Number.isFinite(midterm + final) || midterm + final < 0 || midterm + final > 100)) {
    return res.status(400).json({ message: "الإجمالي يجب أن يكون من 0 إلى 100" });
  }
  return next();
};

const validateCredits = (req, res, next) => {
  const credits = Number(req.body.credits);
  const totalCredits = req.body.total_credits_required === undefined
    ? undefined
    : Number(req.body.total_credits_required);

  if (!Number.isInteger(credits) || credits < 1 || credits > 30) {
    return res.status(400).json({ message: "الساعات المعتمدة للمادة يجب أن تكون عدداً من 1 إلى 30" });
  }
  if (totalCredits !== undefined && (!Number.isInteger(totalCredits) || totalCredits < 1)) {
    return res.status(400).json({ message: "الساعات المعتمدة الإجمالية يجب أن تكون رقماً موجباً" });
  }
  return next();
};

module.exports = {
  authenticate,
  requireRole,
  SUPPORTED_ROLES,
  validateUserInput,
  validateGrade,
  validateCredits
};
