import React, { useEffect, useState } from 'react';
import { Button, Form, Card, Container, Row, Col } from 'react-bootstrap';
import api from '../../api';
import 'bootstrap/dist/css/bootstrap.min.css';

function AddAdmin() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [role, setRole] = useState('admin');
  const [majorId, setMajorId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [lookup, setLookup] = useState({ departments: [], majors: [] });
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    api
      .get('/api/admin/academic/lookup', { withCredentials: true })
      .then((response) => {
        setLookup({
          departments: response.data.departments || [],
          majors: response.data.majors || []
        });
      })
      .catch(() => setError('تعذر تحميل الأقسام والتخصصات'));
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();

    const adminData = {
      full_name: fullName,
      email,
      password,
      phone,
      address,
      role,
      ...(role === 'student' ? { major_id: majorId } : {}),
      ...(role === 'instructor' ? { department_id: departmentId } : {})
    };

    api
      .post('/api/admin/add-admin', adminData, { withCredentials: true })
      .then((response) => {
        setSuccessMessage('تم إنشاء المستخدم بنجاح');
        setError('');
        // يمكن إعادة التوجيه إلى صفحة أخرى أو إعادة تحميل البيانات
      })
      .catch((error) => {
        if (error.response && error.response.data && error.response.data.message) {
          setError(error.response.data.message); // رسالة مخصصة من الباك اند
        } else {
          setError('فشل في إنشاء المستخدم، تأكد من صحة البيانات.');
        }
        setSuccessMessage('');
      });
  };

  return (
    <Container className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh' }}>
      <Row className="justify-content-center w-100">
        <Col md={6} sm={12}>
          <Card className="shadow-lg">
            <Card.Body>
              <Card.Title className="text-center mb-4">إضافة مستخدم</Card.Title>
              {error && <div className="alert alert-danger">{error}</div>}
              {successMessage && <div className="alert alert-success">{successMessage}</div>}
              <Form onSubmit={handleSubmit}>
                <Form.Group controlId="formFullName" className="mb-3">
                  <Form.Label>الاسم الكامل</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="أدخل الاسم الكامل"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </Form.Group>

                <Form.Group controlId="formEmail" className="mb-3">
                  <Form.Label>البريد الإلكتروني</Form.Label>
                  <Form.Control
                    type="email"
                    placeholder="أدخل البريد الإلكتروني"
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

                <Form.Group controlId="formPhone" className="mb-3">
                  <Form.Label>رقم الهاتف</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="أدخل رقم الهاتف"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </Form.Group>

                <Form.Group controlId="formAddress" className="mb-3">
                  <Form.Label>العنوان</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="أدخل العنوان"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    required
                  />
                </Form.Group>

                <Form.Group controlId="formRole" className="mb-3">
                  <Form.Label>الدور</Form.Label>
                  <Form.Select
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      setMajorId('');
                      setDepartmentId('');
                    }}
                  >
                    <option value="admin">أدمن</option>
                    <option value="registrar">موظف قبول وتسجيل (registrar)</option>
                    <option value="instructor">مدرّس</option>
                    <option value="student">طالب</option>
                  </Form.Select>
                </Form.Group>

                {role === 'student' && (
                  <Form.Group controlId="formMajor" className="mb-3">
                    <Form.Label>التخصص</Form.Label>
                    <Form.Select
                      value={majorId}
                      onChange={(e) => setMajorId(e.target.value)}
                      required
                    >
                      <option value="">اختر التخصص</option>
                      {lookup.majors.map((major) => (
                        <option key={major.id} value={major.id}>
                          {major.name} ({major.total_credits_required || 0} ساعة)
                        </option>
                      ))}
                    </Form.Select>
                  </Form.Group>
                )}

                {role === 'instructor' && (
                  <Form.Group controlId="formDepartment" className="mb-3">
                    <Form.Label>القسم</Form.Label>
                    <Form.Select
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      required
                    >
                      <option value="">اختر القسم</option>
                      {lookup.departments.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))}
                    </Form.Select>
                  </Form.Group>
                )}

                <Button variant="primary" type="submit" className="w-100">
                  إضافة المستخدم
                </Button>
              </Form>
            </Card.Body>
           
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default AddAdmin;
