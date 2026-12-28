import React, { useEffect, useState } from 'react';
import {
  FaEnvelope,
  FaLock,
  FaEye,
  FaEyeSlash,
  FaSignInAlt,
  FaGraduationCap,
  FaUserCog,
  FaChalkboardTeacher,
  FaUserGraduate
} from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import Cookies from 'js-cookie';
import api from '../../api';
import './LoginPage.css';

const getDashboardPath = (role) => {
  const normalizedRole = String(role || '').trim().toLowerCase();
  if (normalizedRole === 'admin') return '/admin-dashboard';
  if (normalizedRole === 'registrar') return '/registrar-dashboard';
  if (normalizedRole === 'instructor') return '/instructor-dashboard';
  if (normalizedRole === 'student') return '/student-dashboard';
  return null;
};

const demoAccounts = [
  {
    role: 'registrar',
    label: 'مسؤول التسجيل',
    email: 'demo.registrar@od-university.example',
    password: 'OD-University-Seed-ChangeMe-2027!',
    icon: FaUserCog
  },
  {
    role: 'instructor',
    label: 'مدرس',
    email: 'demo.instructor@od-university.example',
    password: 'OD-University-Seed-ChangeMe-2027!',
    icon: FaChalkboardTeacher
  },
  {
    role: 'student',
    label: 'طالب',
    email: 'demo.student@od-university.example',
    password: 'OD-University-Seed-ChangeMe-2027!',
    icon: FaUserGraduate
  }
];

const showDemoAccounts =
  process.env.REACT_APP_DEMO_MODE === 'true' ||
  process.env.REACT_APP_PRESENTATION_MODE === 'true' ||
  process.env.NODE_ENV === 'development';

const hasArabic = (text) => typeof text === 'string' && /[\u0600-\u06FF]/.test(text);

function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get('/api/auth/me')
      .then((response) => {
        const role = String(
          response.data?.user?.role || response.data?.role || ''
        )
          .trim()
          .toLowerCase();
        const dashboardPath = getDashboardPath(role);
        if (
          dashboardPath &&
          (window.location.pathname === '/' || window.location.pathname === '/login')
        ) {
          navigate(dashboardPath, { replace: true });
        }
      })
      .catch(() => {});
  }, [navigate]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;

    const normalizedEmail = email.trim();
    const normalizedPassword = password.trim();
    if (!normalizedEmail || !normalizedPassword) {
      setError('البريد الإلكتروني وكلمة المرور مطلوبان');
      return;
    }

    const loginData = { email: normalizedEmail, password };
    setLoading(true);
    setError('');

    api
      .post('/api/auth/login', loginData)
      .then((response) => {
        const role = String(
          response.data.role || response.data.user?.role || ''
        )
          .trim()
          .toLowerCase();

        const dashboardPath = getDashboardPath(role);
        if (!dashboardPath) {
          setError('الدور الوارد من الخادم غير مدعوم');
          return;
        }

        Cookies.set('role', role, { expires: 7, path: '/' });
        const studentId = response.data.student_id || response.data.user?.student_id;
        if (studentId != null) {
          Cookies.set('student_id', studentId, { expires: 7, path: '/' });
        } else {
          Cookies.remove('student_id', { path: '/' });
        }

        navigate(dashboardPath, { replace: true });
      })
      .catch((err) => {
        const status = err.response?.status;
        const responseMessage = err.response?.data?.message;

        if (status === 429) {
          setError(
            hasArabic(responseMessage)
              ? responseMessage
              : 'تم تجاوز عدد المحاولات المسموح بها. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.'
          );
        } else if (status === 401 || status === 403) {
          setError(
            hasArabic(responseMessage)
              ? responseMessage
              : 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
          );
        } else if (status === 400) {
          setError(
            hasArabic(responseMessage)
              ? responseMessage
              : 'يرجى التحقق من صحة البريد الإلكتروني وكلمة المرور'
          );
        } else if (status >= 500) {
          setError(
            hasArabic(responseMessage)
              ? responseMessage
              : 'حدث خطأ في الخادم أثناء تسجيل الدخول. يرجى المحاولة لاحقاً.'
          );
        } else {
          setError('تعذر الاتصال بالخادم. يرجى المحاولة لاحقاً.');
        }

        console.error('Login failed:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const handleDemoFill = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
  };

  return (
    <main
      className="od-auth-page"
      dir="rtl"
      style={{
        backgroundImage: `url(${process.env.PUBLIC_URL || ''}/bg.jpeg)`
      }}
    >
      <div className="od-auth-backdrop" aria-hidden="true" />

      <section className="od-auth-card" aria-label="تسجيل الدخول إلى نظام OD-university">
        {/* Right Column (RTL): Login Form */}
        <div className="od-auth-form-panel">
          <div className="od-auth-heading">
            <h1>مرحباً بك</h1>
            <p>سجل الدخول للوصول إلى حسابك الأكاديمي</p>
          </div>

          {error && (
            <div className="od-auth-error" role="alert" aria-live="polite">
              {error}
            </div>
          )}

          <form className="od-auth-form" onSubmit={handleSubmit} noValidate>
            <div className="od-auth-field">
              <label htmlFor="od-login-email" className="od-auth-label">
                البريد الإلكتروني
              </label>
              <div className="od-auth-input-wrap">
                <span className="od-auth-input-icon" aria-hidden="true">
                  <FaEnvelope />
                </span>
                <input
                  id="od-login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@university.edu"
                  className="od-auth-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div className="od-auth-field">
              <label htmlFor="od-login-password" className="od-auth-label">
                كلمة المرور
              </label>
              <div className="od-auth-input-wrap">
                <span className="od-auth-input-icon" aria-hidden="true">
                  <FaLock />
                </span>
                <input
                  id="od-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="أدخل كلمة المرور"
                  className="od-auth-input od-auth-input-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  required
                />
                <button
                  type="button"
                  className="od-auth-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  disabled={loading}
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="od-auth-submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="od-auth-spinner" aria-hidden="true" />
                  <span>جارٍ تسجيل الدخول...</span>
                </>
              ) : (
                <>
                  <FaSignInAlt aria-hidden="true" />
                  <span>تسجيل الدخول</span>
                </>
              )}
            </button>
          </form>

          {showDemoAccounts && (
            <section
              className="od-auth-demo"
              aria-label="حسابات العرض التجريبية Demo accounts"
            >
              <div className="od-auth-demo-warning">
                حسابات العرض التجريبية مخصصة لبناء العرض فقط وليست حسابات تسجيل عام.
                Demo accounts are for UI/demo building only, not for general registration.
              </div>
              <div className="od-auth-demo-grid">
                {demoAccounts.map((account) => {
                  const Icon = account.icon;
                  return (
                    <button
                      key={account.role}
                      type="button"
                      className="od-auth-demo-btn"
                      onClick={() => handleDemoFill(account)}
                      disabled={loading}
                    >
                      <Icon aria-hidden="true" />
                      <span>{account.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Left Column (RTL): Visual Brand Panel */}
        <aside className="od-auth-visual-panel" aria-label="الهوية الجامعية OD-university">
          <img
            src={`${process.env.PUBLIC_URL || ''}/login-bg.png`}
            alt="حرم OD-university الجامعي"
            className="od-auth-visual-img"
          />
          <div className="od-auth-visual-overlay" aria-hidden="true" />
          <div className="od-auth-visual-content">
            <div className="od-auth-brand-icon" aria-hidden="true">
              <FaGraduationCap />
            </div>
            <h2 className="od-auth-brand-title">OD-university</h2>
            <p className="od-auth-brand-subtitle">نظام الإدارة الأكاديمية</p>
            <div className="od-auth-brand-divider-wrap">
              <span className="od-auth-divider-line" aria-hidden="true" />
              <span className="od-auth-brand-tagline">معاً نحو تعليم متميز</span>
              <span className="od-auth-divider-line" aria-hidden="true" />
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

export default LoginPage;
