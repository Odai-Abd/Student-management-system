import React, { useEffect, useState } from "react";
import { Card, Form, Button, Spinner, Table } from "react-bootstrap";
import { FaExchangeAlt, FaTrash } from "react-icons/fa";
import api from "../../api";

function RegistrarEnrollment() {
  const [students, setStudents] = useState([]);
  const [sections, setSections] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [studentId, setStudentId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([
      api.get("/api/admin/students"),
      api.get("/api/admin/academic/sections")
    ]).then(([studentsResponse, sectionsResponse]) => {
      setStudents(studentsResponse.data);
      setSections(sectionsResponse.data);
    }).finally(() => setLoading(false));
  }, []);

  const loadRegistrations = async (id) => {
    if (!id) {
      setRegistrations([]);
      return;
    }
    try {
      const response = await api.get("/api/admin/student-course", {
        params: { student_id: id }
      });
      setRegistrations(response.data);
    } catch (error) {
      setMessage(error.response?.data?.message || "تعذر تحميل المواد المسجّلة");
    }
  };

  const handleStudentChange = (id) => {
    setStudentId(id);
    setSectionId("");
    setMessage("");
    loadRegistrations(id);
  };

  const enroll = async () => {
    if (!studentId || !sectionId) {
      setMessage("يرجى اختيار الطالب والشعبة");
      return;
    }
    try {
      await api.post("/api/admin/student-course", {
        student_id: studentId,
        section_id: sectionId
      });
      setMessage("تم تسجيل الطالب في الشعبة بنجاح");
      await loadRegistrations(studentId);
      const sectionsResponse = await api.get("/api/admin/academic/sections");
      setSections(sectionsResponse.data);
    } catch (error) {
      setMessage(error.response?.data?.message || "تعذر التسجيل");
    }
  };

  const withdraw = async () => {
    if (!studentId) return;
    try {
      await api.delete(`/api/admin/student-course/${studentId}`);
      setMessage("تم سحب التسجيلات بنجاح");
      await loadRegistrations(studentId);
      const sectionsResponse = await api.get("/api/admin/academic/sections");
      setSections(sectionsResponse.data);
    } catch (error) {
      setMessage(error.response?.data?.message || "تعذر السحب");
    }
  };

  const withdrawSection = async (sectionIdToDrop) => {
    if (!window.confirm("هل تريد سحب هذه المادة من الطالب؟")) return;
    try {
      await api.delete(`/api/admin/student-course/${studentId}/${sectionIdToDrop}`);
      setMessage("تم سحب المادة من الطالب بنجاح");
      await loadRegistrations(studentId);
      const sectionsResponse = await api.get("/api/admin/academic/sections");
      setSections(sectionsResponse.data);
    } catch (error) {
      setMessage(error.response?.data?.message || "تعذر سحب المادة");
    }
  };

  const formatTime = (value) => value ? String(value).slice(0, 5) : "-";

  if (loading) return <div className="od-loading"><Spinner animation="border" /></div>;

  return (
    <Card className="shadow-sm border-0">
      <Card.Header className="od-table-toolbar">
        <h5 className="od-toolbar-title">التسجيل والسحب</h5>
      </Card.Header>
      <Card.Body>
        {message && <div className="alert alert-info">{message}</div>}
        <div className="d-flex flex-wrap gap-3 align-items-end mb-3">
          <Form.Group className="flex-grow-1" style={{ minWidth: 220 }}>
            <Form.Label>الطالب</Form.Label>
            <Form.Select value={studentId} onChange={e => handleStudentChange(e.target.value)}>
              <option value="">اختر الطالب</option>
              {students.map(student => <option key={student.id} value={student.id}>{student.full_name}</option>)}
            </Form.Select>
          </Form.Group>
          <Form.Group className="flex-grow-1" style={{ minWidth: 220 }}>
            <Form.Label>الشعبة</Form.Label>
            <Form.Select value={sectionId} onChange={e => setSectionId(e.target.value)}>
              <option value="">اختر الشعبة</option>
              {sections.map(section => (
                <option
                  key={section.id}
                  value={section.id}
                  disabled={Number(section.enrolled_count) >= Number(section.capacity)}
                >
                  {section.course_code} - {section.course_name}
                  {" | "}شعبة {section.section_number}
                  {" | "}{section.term_name}
                  {" | "}{section.days || "الأيام غير محددة"}
                  {" | "}{section.instructor_name || "بدون مدرس"}
                  {" | "}{section.enrolled_count || 0} / {section.capacity}
                  {Number(section.enrolled_count) >= Number(section.capacity) ? " - مكتملة" : ""}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          <Button className="od-primary-action" onClick={enroll}><FaExchangeAlt /> تسجيل</Button>
          <Button className="od-delete-button" onClick={withdraw}><FaTrash /> سحب جميع التسجيلات</Button>
        </div>
        {studentId && (
          <>
            <h6 className="mt-4 mb-3">المواد المسجّلة حالياً</h6>
            {registrations.length === 0 ? (
              <div className="alert alert-secondary">لا توجد مواد مسجّلة لهذا الطالب</div>
            ) : (
              <Table responsive striped bordered>
                <thead>
                  <tr>
                    <th>المادة</th>
                    <th>الرمز</th>
                    <th>الشعبة</th>
                    <th>الفصل</th>
                    <th>الأيام</th>
                    <th>المدرّس</th>
                    <th>الوقت</th>
                    <th>القاعة</th>
                    <th>الإجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {registrations.map(registration => (
                    <tr key={registration.enrollment_id}>
                      <td>{registration.course_name}</td>
                      <td>{registration.course_code}</td>
                      <td>{registration.section_number}</td>
                      <td>{registration.term_name}</td>
                      <td>{registration.days || "غير محدد"}</td>
                      <td>{registration.instructor_name || "بدون مدرس"}</td>
                      <td>{formatTime(registration.start_time)} - {formatTime(registration.end_time)}</td>
                      <td>{registration.room || "-"}</td>
                      <td>
                        <Button
                          size="sm"
                          className="od-delete-button"
                          onClick={() => withdrawSection(registration.section_id)}
                        >
                          سحب المادة
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </>
        )}
      </Card.Body>
    </Card>
  );
}

export default RegistrarEnrollment;
