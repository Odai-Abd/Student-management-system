import React, { useState, useEffect } from 'react';
import { Card, Container, Row, Col, Spinner, Table } from 'react-bootstrap';
import api from '../../api';
import Cookies from 'js-cookie'; // ✅ استيراد js-cookie

function ViewStudentCourses() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStudentCourses();
  }, []);

  const fetchStudentCourses = () => {
    const studentId = Cookies.get('student_id'); // ✅ جلب student_id من الكوكيز
    if (!studentId) {
      console.error('Student ID not found in cookies');
      setLoading(false);
      return;
    }

    api
      .get(`/api/student/courses-student/${studentId}`)
      .then((response) => {
        setCourses(response.data);
        setLoading(false);
      })
      .catch((error) => {
        console.error('Error fetching student courses', error);
        setLoading(false);
      });
  };

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={10}>
          <Card className="shadow-sm border-0">
            <Card.Header style={{ textAlign: 'right' }}>
              مواد الطالب
            </Card.Header>

            <Card.Body>
              {loading ? (
                <div className="text-center my-4">
                  <Spinner animation="border" variant="primary" />
                </div>
              ) : courses.length > 0 ? (
                <div className="od-table-scroll">
                  <Table hover className="od-data-table" dir="rtl">
                    <thead><tr><th>اسم المادة</th><th>القسم</th><th>الساعات</th></tr></thead>
                    <tbody>
                      {courses.map((course) => (
                        <tr key={course.id}>
                          <td><strong>{course.name}</strong></td>
                          <td>{course.department}</td>
                          <td>{course.credits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              ) : (
                <p className="text-center text-muted">لا توجد دورات للطالب</p>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default ViewStudentCourses;
