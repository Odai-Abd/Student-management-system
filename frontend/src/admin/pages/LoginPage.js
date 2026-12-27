import React, { useEffect, useState } from 'react';
import { Button, Form, Card, Container, Row, Col } from 'react-bootstrap';
import {
  FaEnvelope,
  FaLock,
  FaGraduationCap,
  FaUserShield,
  FaUserCog,
  FaChalkboardTeacher,
  FaUserGraduate
} from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import api from '../../api';
import Cookies from 'js-cookie';
import '../../components/AppShell.css';


// استيراد ملف CSS الخاص بـ Bootstrap
import 'bootstrap/dist/css/bootstrap.min.css';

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
    role: 'admin',
    label: 'مدير النظام',
    email: 'admin@od-university.edu',
    password: '12345678',
    icon: FaUserShield
  },
  {
    role: 'registrar',
    label: 'مسؤول التسجيل',
    email: 'registrar@od-university.edu',
    password: '12345678',
    icon: FaUserCog
  },
  {
    role: 'instructor',
    label: 'مدرّس',
    email: 'instructor@od-university.edu',
    password: '12345678',
    icon: FaChalkboardTeacher
  },
  {
    role: 'student',
    label: 'طالب',
    email: 'student@od-university.edu',
    password: '12345678',
    icon: FaUserGraduate
  }
];

const demoModeEnabled =
  process.env.REACT_APP_DEMO_MODE === 'true' ||
  process.env.REACT_APP_PRESENTATION_MODE === 'true' ||
  process.env.NODE_ENV === 'development';

function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/api/auth/me')
      .then((response) => {
        const role = String(
          response.data?.user?.role || response.data?.role || ''
        ).trim().toLowerCase();
        const dashboardPath = getDashboardPath(role);
        if (dashboardPath && (window.location.pathname === '/' || window.location.pathname === '/login')) {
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

    api.post('/api/auth/login', loginData)
      .then((response) => {
        const role = String(
          response.data.role || response.data.user?.role || ''
        ).trim().toLowerCase();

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
      .catch((error) => {
        if (error.response?.status === 400 || error.response?.status === 403) {
          const responseMessage = error.response?.data?.message;
          const arabicMessage = responseMessage && /[\u0600-\u06FF]/.test(responseMessage);
          setError(arabicMessage ? responseMessage : 'البريد الإلكتروني أو كلمة المرور غير صحيحة');
        } else {
          setError('تعذر الاتصال بالخادم');
        }
        console.error('Login failed:', error);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  return (
    <main className="od-login-page" dir="rtl">
      <Container fluid>
        <Row className="od-login-grid">
          <Col lg={7} className="od-login-brand-panel d-none d-lg-flex">
            <div className="od-login-brand">
              <div className="od-login-logo"><FaGraduationCap /></div>
              <h1>OD-university</h1>
              <p>نظام الإدارة الأكاديمية</p>
              <div className="od-login-feature">
                <span className="od-status-dot" />
                إدارة أكاديمية واضحة ومتاحة للجميع
              </div>
            </div>
          </Col>
          <Col lg={5} md={12} className="od-login-form-panel">
            <Card className="od-login-card">
              <Card.Body>
                <div className="od-login-mobile-logo d-lg-none"><FaGraduationCap /></div>
                <div className="od-login-heading">
                  <h2>مرحباً بك</h2>
                  <p>سجّل الدخول للوصول إلى حسابك الأكاديمي</p>
                </div>
                {error && <div className="alert alert-danger" role="alert">{error}</div>}
                <Form onSubmit={handleSubmit}>
                  <Form.Group controlId="formEmail" className="mb-3">
                    <Form.Label>البريد الإلكتروني</Form.Label>
                    <div className="od-input-with-icon">
                      <FaEnvelope />
                      <Form.Control
                        type="email"
                        placeholder="name@university.edu"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        dir="ltr"
                      />
                    </div>
                  </Form.Group>

                  <Form.Group controlId="formPassword" className="mb-4">
                    <Form.Label>كلمة المرور</Form.Label>
                    <div className="od-input-with-icon">
                      <FaLock />
                      <Form.Control
                        type="password"
                        placeholder="أدخل كلمة المرور"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        dir="ltr"
                      />
                    </div>
                  </Form.Group>

                  <Button variant="primary" type="submit" className="w-100 od-login-button" disabled={loading}>
                    {loading ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول'}
                  </Button>
                </Form>
                {demoModeEnabled && (
                  <section className="od-demo-sandbox" aria-label="حسابات العرض التجريبي">
                    <div className="od-demo-warning">
                      حسابات العرض التجريبية مخصصة لبيئة العرض فقط، وليست حسابات تسجيل عام.
                    </div>
                    <div className="od-demo-grid">
                      {demoAccounts.map((account) => (
                        <button
                          type="button"
                          className="od-demo-account"
                          key={account.role}
                          onClick={() => {
                            setEmail(account.email);
                            setPassword(account.password);
                            setError('');
                          }}
                        >
                          <account.icon />
                          <span>{account.label}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </main>
  );
}

export default LoginPage;
