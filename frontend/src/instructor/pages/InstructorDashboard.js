import React, { useEffect, useState } from "react";
import { Card, Table, Form, Button, Row, Col } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import { FaChalkboardTeacher, FaUsers, FaChartBar, FaClipboardCheck } from "react-icons/fa";
import api from "../../api";
import AppShell from "../../components/AppShell";
import InstructorAttendance from "./InstructorAttendance";

function InstructorDashboard() {
  const [sections, setSections] = useState([]);
  const [selected, setSelected] = useState("");
  const [students, setStudents] = useState([]);
  const [activeKey, setActiveKey] = useState("sections");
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
    Cookies.remove("role");
    navigate("/");
  };

  const updateStudent = (index, field, value) => {
    setStudents(current => current.map((student, studentIndex) =>
      studentIndex === index ? { ...student, [field]: value } : student
    ));
  };

  const pageMeta = {
    sections: ["لوحة المدرّس", "إدارة الشعب الدراسية ودرجات الطلاب"],
    students: ["طلاب الشعب", "عرض طلاب الشعب المخصصة فقط"],
    grades: ["إدارة العلامات", "تسجيل وتحديث درجات الطلاب"],
    attendance: ["الحضور والغياب", "إنشاء الجلسات وتسجيل حضور شُعبك"]
  };

  return (
    <AppShell
      title={pageMeta[activeKey][0]}
      description={pageMeta[activeKey][1]}
      roleLabel="مدرّس"
      userName="حساب المدرّس"
      navGroups={[{
        label: "القائمة الرئيسية",
        items: [
          { key: "sections", label: "الشعب المخصصة", icon: FaChalkboardTeacher },
          { key: "students", label: "طلاب الشعب", icon: FaUsers },
          { key: "grades", label: "إدارة العلامات", icon: FaChartBar },
          { key: "attendance", label: "الحضور والغياب", icon: FaClipboardCheck }
        ]
      }]}
      activeKey={activeKey}
      onNavigate={setActiveKey}
      onLogout={logout}
    >
      {activeKey === "attendance" ? (
        <InstructorAttendance sections={sections} />
      ) : (
      <Row>
        <Col md={4}>
          <Card>
            <Card.Header>الشُعب المخصصة</Card.Header>
            <Card.Body>
              <Form.Select value={selected} onChange={e => loadStudents(e.target.value)}>
                <option value="">اختر الشعبة</option>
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
            <Card.Header>طلاب الشعبة</Card.Header>
            <Card.Body>
              <div className="od-table-scroll">
              <Table hover className="od-data-table">
                <thead><tr><th>الطالب</th><th>نصفي</th><th>نهائي</th><th>المجموع</th><th>التقدير</th><th>النقاط</th><th></th></tr></thead>
                <tbody>
                  {students.map((student, index) => (
                    <tr key={student.enrollment_id}>
                      <td>{student.full_name}</td>
                      <td><Form.Control type="number" min="0" max="40" value={student.midterm ?? ""} onChange={e => updateStudent(index, "midterm", e.target.value)} /></td>
                      <td><Form.Control type="number" min="0" max="60" value={student.final ?? ""} onChange={e => updateStudent(index, "final", e.target.value)} /></td>
                      <td>{student.total ?? "-"}</td>
                      <td>{student.letter_grade ?? "-"}</td>
                      <td>{student.grade_points ?? "-"}</td>
                      <td><Button size="sm" onClick={() => saveGrade(student)}>حفظ</Button></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
      )}
    </AppShell>
  );
}

export default InstructorDashboard;
