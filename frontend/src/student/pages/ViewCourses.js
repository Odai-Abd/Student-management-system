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
              جدول المواد للطالب
            </Card.Header>

            <Card.Body>
              {loading ? (
                <div className="text-center my-4">
                  <Spinner animation="border" variant="primary" />
                </div>
              ) : courses.length > 0 ? (
                <div className="od-table-scroll">
                  <Table hover className="od-data-table" dir="rtl">
                    <thead>
                      <tr>
                        <th>رمز المادة</th>
                        <th>اسم المادة</th>
                        <th>الشعبة</th>
                        <th>الأيام</th>
                        <th>الوقت</th>
                        <th>القاعة</th>
                        <th>المدرّس</th>
                        <th>الفصل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courses.map((course) => (
                        <tr key={course.enrollment_id}>
                          <td>{course.code}</td>
                          <td><strong>{course.name}</strong></td>
                          <td>{course.section_number}</td>
                          <td>{course.days || "غير محدد"}</td>
                          <td dir="ltr">
                            {course.start_time ? String(course.start_time).slice(0, 5) : "--:--"}
                            {" - "}
                            {course.end_time ? String(course.end_time).slice(0, 5) : "--:--"}
                          </td>
                          <td>{course.room || "-"}</td>
                          <td>{course.instructor_name || "بدون مدرس"}</td>
                          <td>{course.term_name}</td>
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
