import React, { useState, useEffect } from "react";
import { Card, Container, Row, Col, Table, Spinner } from "react-bootstrap";
import api from "../../api";
import Cookies from "js-cookie"; // ✅ استيراد js-cookie
import { formatGradeStatus } from "../../utils/displayFormatters";

function ViewGrades() {
  // استرجاع student_id من الكوكيز
  const student_id = Cookies.get("student_id");
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (student_id) {
      const fetchStudentGrades = () => {
        setLoading(true);
        api
          .get(`/api/student/grades/${student_id}`)
          .then((response) => {
            setGrades(response.data);
            setLoading(false);
          })
          .catch((error) => {
            console.error("Error fetching grades", error);
            setLoading(false);
          });
      };
      fetchStudentGrades();
    } else {
      console.error("Student ID is not available");
    }
  }, [student_id]);

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={10}>
          <Card className="shadow-sm border-0">
            <Card.Header style={{ textAlign: "right" }}>
              درجات الطالب
            </Card.Header>

            <Card.Body>
              {loading ? (
                <div className="text-center my-4">
                  <Spinner animation="border" variant="primary" />
                </div>
              ) : (
                <div className="od-table-scroll">
                <Table hover className="od-data-table mt-3">
                  <thead>
                    <tr>
                      <th>اسم المادة</th>
                      <th>درجة الامتحان النصفي</th>
                      <th>درجة الامتحان النهائي</th>
                      <th>الإجمالي</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grades.length > 0 ? (
                      grades.map((grade) => (
                        <tr key={grade.id}>
                          <td>{grade.course_name}</td>
                          <td>{grade.midterm}</td>
                          <td>{grade.final}</td>
                          <td>{grade.total}</td>
                          <td>{formatGradeStatus(grade.status)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="5" className="text-center">
                          لا توجد درجات للطالب
                        </td>
                      </tr>
                    )}
                  </tbody>
                </Table>
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default ViewGrades;
