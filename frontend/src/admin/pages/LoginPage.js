import React, { useEffect, useState } from 'react';
import { Button, Form, Card, Container, Row, Col } from 'react-bootstrap';
import { FaEnvelope, FaLock, FaGraduationCap } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import api from '../../api';
import Cookies from 'js-cookie';
import '../../components/AppShell.css';


// استيراد ملف CSS الخاص بـ Bootstrap
import 'bootstrap/dist/css/bootstrap.min.css';

const getDashboardPath = (role) => {
  const normalizedRole = String(role || '').trim().toLowerCase();
  if (normalizedRole === 'admin') return '/admin-dashboard';
  if (normalizedRole === 'instructor') return '/instructor-dashboard';
  if (normalizedRole === 'student') return '/student-dashboard';
  return null;
};

function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/api/auth/me')
      .then((response) => {
        const role = String(response.data?.role || '').trim().toLowerCase();
        const dashboardPath = getDashboardPath(role);
        if (dashboardPath) {
          navigate(dashboardPath, { replace: true });
        }
      })
      .catch(() => {});
  }, [navigate]);

  const handleSubmit = (e) => {
    e.preventDefault();

    const loginData = { email, password };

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

        const studentId = response.data.student_id;
        if (studentId) {
          Cookies.set('student_id', studentId, { expires: 7, path: '/' });
        } else {
          Cookies.remove('student_id');
        }

        navigate(dashboardPath, { replace: true });
      })
      .catch((error) => {
        if (error.response?.status === 400 || error.response?.status === 403) {
          setError(error.response?.data?.message || 'البريد الإلكتروني أو كلمة المرور غير صحيحة');
        } else {
          setError('تعذر الاتصال بالخادم');
        }
        console.error('Login failed:', error);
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

                  <Button variant="primary" type="submit" className="w-100 od-login-button">
                    تسجيل الدخول
                  </Button>
                </Form>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    </main>
  );
}

export default LoginPage;
