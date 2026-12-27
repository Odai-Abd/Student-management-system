import React, { useEffect, useState } from "react";
import { Card, Row, Col } from "react-bootstrap";
import api from "../../api";

function StudentAcademic() {
  const [gpa, setGpa] = useState({ term_gpa: 0, cgpa: 0 });

  useEffect(() => {
    api.get("/api/student/me/gpa")
      .then(response => setGpa(response.data));
  }, []);

  return (
    <Row className="mb-3">
      <Col md={6}>
        <Card className="text-center">
          <Card.Body><h6>GPA الفصل الحالي</h6><h2>{Number(gpa.term_gpa).toFixed(2)}</h2></Card.Body>
        </Card>
      </Col>
      <Col md={6}>
        <Card className="text-center">
          <Card.Body><h6>CGPA</h6><h2>{Number(gpa.cgpa).toFixed(2)}</h2></Card.Body>
        </Card>
      </Col>
    </Row>
  );
}

export default StudentAcademic;
