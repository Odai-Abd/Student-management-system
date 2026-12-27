import React, { useState, useEffect } from "react";
import { Alert, Button, Card, ListGroup, Container, Row, Col } from "react-bootstrap";
import api from "../../api";

function StudentProfile() {
  const [studentInfo, setStudentInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const loadProfile = async () => {
      try {
        const sessionResponse = await api.get('/api/auth/me');
        const studentId =
          sessionResponse.data?.user?.student_id ?? sessionResponse.data?.student_id;
        if (!studentId) {
          throw new Error("Student ID is missing from the session");
        }

        const profileResponse = await api.get(`/api/student/profile/${studentId}`);
        const profile = Array.isArray(profileResponse.data)
          ? profileResponse.data[0]
          : profileResponse.data;
        if (!profile) {
          throw new Error("Student profile was not returned");
        }
        if (active) setStudentInfo(profile);
      } catch {
        if (active) {
          setError("تعذر تحميل بيانات الطالب. تحقق من اتصالك ثم أعد المحاولة.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProfile();
    return () => {
      active = false;
    };
  }, [retryCount]);

  if (loading) {
    return <div className="od-loading" role="status"><div className="spinner-border text-primary" /></div>;
  }

  if (error) {
    return (
      <Container className="mt-4">
        <Alert variant="danger" role="alert">
          <div>{error}</div>
          <Button className="mt-2" variant="outline-danger" onClick={() => setRetryCount(count => count + 1)}>
            إعادة المحاولة
          </Button>
        </Alert>
      </Container>
    );
  }

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={8}>
          <Card className="shadow-sm h-100">
            <Card.Header style={{ textAlign: "right" }}>
              معلومات الطالب
            </Card.Header>
            <Card.Body>
              <ListGroup variant="flush">
                <ListGroup.Item className="d-flex justify-content-between">
                  <strong>الاسم الكامل:</strong>
                  <span>{studentInfo.full_name}</span>
                </ListGroup.Item>
                <ListGroup.Item className="d-flex justify-content-between">
                  <strong>البريد الإلكتروني:</strong>
                  <span>{studentInfo.email}</span>
                </ListGroup.Item>
                <ListGroup.Item className="d-flex justify-content-between">
                  <strong>رقم الهاتف:</strong>
                  <span>{studentInfo.phone}</span>
                </ListGroup.Item>
                <ListGroup.Item className="d-flex justify-content-between">
                  <strong>العنوان:</strong>
                  <span>{studentInfo.address}</span>
                </ListGroup.Item>
              </ListGroup>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default StudentProfile;
