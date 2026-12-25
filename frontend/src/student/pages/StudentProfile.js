import React, { useState, useEffect } from "react";
import { Card, ListGroup, Container, Row, Col } from "react-bootstrap";
import api from "../../api";

function StudentProfile() {
  const [studentInfo, setStudentInfo] = useState(null);

  useEffect(() => {
    api.get('/api/auth/me')
      .then((response) => {
        const id = response.data?.user?.id;
        if (!id) return;

        api
          .get(`/api/student/profile/${id}`)
          .then((profileResponse) => {
            setStudentInfo(profileResponse.data[0]);
          })
          .catch((error) => {
            console.error("Error fetching student profile data", error);
          });
      })
      .catch((error) => {
        console.error("User is not logged in", error);
      });
  }, []);

  if (!studentInfo) {
    return <div className="od-loading" role="status"><div className="spinner-border text-primary" /></div>;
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
