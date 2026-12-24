import React, { useEffect, useState } from "react";
import { Card, Container, Table, Form, Button, Row, Col } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import api from "../../api";

function InstructorDashboard() {
  const [sections, setSections] = useState([]);
  const [selected, setSelected] = useState("");
  const [students, setStudents] = useState([]);
  const navigate = useNavigate();

  const loadSections = async () => {
    const response = await api.get("/api/instructor/sections");
    setSections(response.data);
  };

  const loadStudents = async (sectionId) => {
    setSelected(sectionId);
    if (!sectionId) return setStudents([]);
    const response = await api.get(`/api/instructor/sections/${sectionId}/students`);
    setStudents(response.data);
  };

  useEffect(() => { loadSections(); }, []);

  const saveGrade = async (student) => {
    const payload = {
      midterm: student.midterm === "" || student.midterm == null ? 0 : Number(student.midterm),
      final: student.final === "" || student.final == null ? 0 : Number(student.final)
    };
    if (student.grade_id) {
      await api.put(`/api/instructor/grades/${student.grade_id}`, payload);
    } else {
      await api.put(`/api/instructor/enrollments/${student.enrollment_id}/grade`, payload);
    }
    await loadStudents(selected);
  };

  const logout = async () => {
    await api.post("/api/auth/logout");
    Cookies.remove("student_id");
    Cookies.remove("jwt_token");
    Cookies.remove("role");
    navigate("/");
  };

  const updateStudent = (index, field, value) => {
    setStudents(current => current.map((student, studentIndex) =>
      studentIndex === index ? { ...student, [field]: value } : student
    ));
  };

  return (
    <Container fluid className="p-4">
      <div className="d-flex justify-content-between mb-3">
        <h3>Instructor Dashboard</h3>
        <Button variant="danger" onClick={logout}>Logout</Button>
      </div>
      <Row>
        <Col md={4}>
          <Card>
            <Card.Header>Assigned Sections</Card.Header>
            <Card.Body>
              <Form.Select value={selected} onChange={e => loadStudents(e.target.value)}>
                <option value="">Select section</option>
                {sections.map(section => (
                  <option key={section.id} value={section.id}>
                    {section.course_code} - {section.section_number} ({section.term_name})
                  </option>
                ))}
              </Form.Select>
            </Card.Body>
          </Card>
        </Col>
        <Col md={8}>
          <Card>
            <Card.Header>Students</Card.Header>
            <Card.Body>
              <Table responsive bordered>
                <thead><tr><th>Student</th><th>Midterm</th><th>Final</th><th>Total</th><th>Letter</th><th>Grade Points</th><th></th></tr></thead>
                <tbody>
                  {students.map((student, index) => (
                    <tr key={student.enrollment_id}>
                      <td>{student.full_name}</td>
                      <td><Form.Control type="number" min="0" max="40" value={student.midterm ?? ""} onChange={e => updateStudent(index, "midterm", e.target.value)} /></td>
                      <td><Form.Control type="number" min="0" max="60" value={student.final ?? ""} onChange={e => updateStudent(index, "final", e.target.value)} /></td>
                      <td>{student.total ?? "-"}</td>
                      <td>{student.letter_grade ?? "-"}</td>
                      <td>{student.grade_points ?? "-"}</td>
                      <td><Button size="sm" onClick={() => saveGrade(student)}>Save</Button></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default InstructorDashboard;
