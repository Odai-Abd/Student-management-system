import React, { useEffect, useState } from 'react';
import { Button, Form, Card, Container, Row, Col } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import api from '../../api';
import Cookies from 'js-cookie';


// استيراد ملف CSS الخاص بـ Bootstrap
import 'bootstrap/dist/css/bootstrap.min.css';

const getDashboardPath = (role) => {
  if (role === 'admin') return '/admin-dashboard';
  if (role === 'instructor') return '/instructor-dashboard';
  if (role === 'student') return '/student-dashboard';
  return null;
};

function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const token = Cookies.get('jwt_token');
    const role = String(Cookies.get('role') || '').trim().toLowerCase();

    if (!token) return;

    const dashboardPath = getDashboardPath(role);
    if (dashboardPath) {
      navigate(dashboardPath, { replace: true });
    }
  }, [navigate]);

  const handleSubmit = (e) => {
    e.preventDefault();

    const loginData = { email, password };

    api.post('/api/auth/login', loginData)
      .then((response) => {
        const { token, student_id } = response.data;
        const role = String(
          response.data.role || response.data.user?.role || ''
        ).trim().toLowerCase();

        if (!token) {
          setError('تعذر استلام جلسة تسجيل الدخول');
          return;
        }

        Cookies.set('jwt_token', token, { expires: 7, path: '/' });
        if (student_id) {
          Cookies.set('student_id', student_id, { expires: 7, path: '/' });
        } else {
          Cookies.remove('student_id');
        }
        Cookies.set('role', role, { expires: 7, path: '/' });

        const dashboardPath = getDashboardPath(role);
        if (dashboardPath) {
          navigate(dashboardPath, { replace: true });

          window.setTimeout(() => {
            if (window.location.pathname === '/' || window.location.pathname === '/login') {
              window.location.replace(dashboardPath);
            }
          }, 100);
        } else {
          Cookies.remove('jwt_token');
          Cookies.remove('role');
          setError('الدور الوارد من الخادم غير مدعوم');
        }
      })
      .catch((error) => {
        setError('البريد الإلكتروني أو كلمة المرور غير صحيحة');
        console.log(error);
      });
  };

  return (
    <Container className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh' }}>
      <Row className="justify-content-center w-100">
        <Col md={6} sm={12}>
          <Card className="shadow-lg">
            <Card.Body>
              <Card.Title className="text-center mb-4">تسجيل الدخول</Card.Title>
              {error && <div className="alert alert-danger">{error}</div>}
              <Form onSubmit={handleSubmit}>
                <Form.Group controlId="formEmail" className="mb-3">
                  <Form.Label>البريد الإلكتروني</Form.Label>
                  <Form.Control
                    type="email"
                    placeholder="أدخل بريدك الإلكتروني"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </Form.Group>

                <Form.Group controlId="formPassword" className="mb-3">
                  <Form.Label>كلمة المرور</Form.Label>
                  <Form.Control
                    type="password"
                    placeholder="أدخل كلمة المرور"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Form.Group>

                <Button variant="primary" type="submit" className="w-100">
                  تسجيل الدخول
                </Button>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default LoginPage;
