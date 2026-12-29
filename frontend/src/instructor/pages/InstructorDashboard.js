import React, { useEffect, useState } from "react";
import { Alert, Button, Card, Form, Spinner, Table } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import { FaChalkboardTeacher, FaUsers, FaChartBar, FaClipboardCheck, FaUserCircle } from "react-icons/fa";
import api from "../../api";
import AppShell from "../../components/AppShell";
import AccountProfile from "../../components/AccountProfile";
import InstructorAttendance from "./InstructorAttendance";
import { formatDays, formatTermName } from "../../utils/displayFormatters";

const requestSectionStudents = (sectionId, signal) =>
  api.get(`/api/instructor/sections/${sectionId}/students`, { signal });

const getArabicError = (error, fallback) => {
  const message = error.response?.data?.message;
  return message && /[\u0600-\u06FF]/.test(message) ? message : fallback;
};

function InstructorDashboard() {
  const [sections, setSections] = useState([]);
  const [selectedSection, setSelectedSection] = useState("");
  const [students, setStudents] = useState([]);
  const [activeKey, setActiveKey] = useState("sections");
  const [sectionsLoading, setSectionsLoading] = useState(true);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [error, setError] = useState("");
  const [gradeMessage, setGradeMessage] = useState("");
  const [gradeMessageType, setGradeMessageType] = useState("success");
  const [savingGradeId, setSavingGradeId] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    api.get("/api/instructor/sections", { signal: controller.signal })
      .then(({ data }) => {
        setSections(data);
        setSelectedSection(current => current || data[0]?.id || "");
      })
      .catch((requestError) => {
        if (requestError.code !== "ERR_CANCELED") {
          setError(getArabicError(requestError, "تعذر تحميل الشعب المخصصة"));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSectionsLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedSection || !["students", "grades"].includes(activeKey)) {
      if (!selectedSection) setStudents([]);
      return undefined;
    }

    const controller = new AbortController();
    setStudents([]);
    setStudentsLoading(true);
    setError("");
    requestSectionStudents(selectedSection, controller.signal)
      .then(({ data }) => setStudents(data))
      .catch((requestError) => {
        if (requestError.code !== "ERR_CANCELED") {
          setError(getArabicError(requestError, "تعذر تحميل طلاب الشعبة"));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setStudentsLoading(false);
      });
    return () => controller.abort();
  }, [activeKey, selectedSection]);

  const logout = async () => {
    try {
      await api.post("/api/auth/logout");
      Cookies.remove("student_id");
      Cookies.remove("role");
      navigate("/");
    } catch (logoutError) {
      setError(getArabicError(logoutError, "تعذر تسجيل الخروج"));
    }
  };

  const updateStudent = (index, field, value) => {
    setStudents(current => current.map((student, studentIndex) =>
      studentIndex === index ? { ...student, [field]: value } : student
    ));
  };

  const saveGrade = async (student) => {
    setSavingGradeId(student.enrollment_id);
    setGradeMessage("");
    try {
      const payload = {
        midterm: student.midterm === "" || student.midterm == null ? 0 : Number(student.midterm),
        final: student.final === "" || student.final == null ? 0 : Number(student.final)
      };
      if (student.grade_id) {
        await api.put(`/api/instructor/grades/${student.grade_id}`, payload);
      } else {
        await api.put(`/api/instructor/enrollments/${student.enrollment_id}/grade`, payload);
      }
      const { data } = await requestSectionStudents(selectedSection);
      setStudents(data);
      setGradeMessage(`تم حفظ درجات ${student.full_name} بنجاح`);
      setGradeMessageType("success");
    } catch (saveError) {
      setGradeMessage(getArabicError(saveError, "تعذر حفظ الدرجات. تحقق من القيم والصلاحيات ثم حاول مجدداً."));
      setGradeMessageType("danger");
    } finally {
      setSavingGradeId("");
    }
  };

  const sectionLabel = (section) =>
    `${section.course_name} - شعبة ${section.section_number} (${formatTermName(section.term_name)})`;

  const sectionSelector = (
    <Form.Group className="mb-3" style={{ maxWidth: 520 }}>
      <Form.Label>اختر الشعبة</Form.Label>
      <Form.Select
        value={selectedSection}
        onChange={event => setSelectedSection(event.target.value)}
        aria-label="اختر الشعبة"
      >
        <option value="">اختر الشعبة</option>
        {sections.map(section => (
          <option key={section.id} value={section.id}>{sectionLabel(section)}</option>
        ))}
      </Form.Select>
    </Form.Group>
  );

  const pageMeta = {
    sections: ["الشعب المخصصة", "تفاصيل الشعب المسندة إليك وروابط سريعة لإدارتها"],
    students: ["طلاب الشعب", "عرض البيانات الأكاديمية لطلاب الشعبة المحددة"],
    grades: ["إدارة العلامات", "رصد درجات الطلاب وتحديثها"],
    attendance: ["الحضور والغياب", "تسجيل حضور طلاب الشعبة ومراجعة السجل السابق"],
    profile: ["الملف الشخصي", "عرض وتحديث بيانات حسابك"]
  };

  const renderSections = () => (
    <Card className="shadow-sm border-0">
      <Card.Header><strong>الشعب المخصصة لك</strong></Card.Header>
      <Card.Body className="p-0">
        {sectionsLoading ? (
          <div className="od-loading"><Spinner animation="border" /></div>
        ) : sections.length ? (
          <div className="od-table-scroll">
            <Table hover className="od-data-table" dir="rtl">
              <thead>
                <tr>
                  <th>المادة</th>
                  <th>الشعبة</th>
                  <th>الفصل</th>
                  <th>الأيام والوقت</th>
                  <th>القاعة</th>
                  <th>المسجلون / السعة</th>
                  <th>انتقال سريع</th>
                </tr>
              </thead>
              <tbody>
                {sections.map(section => (
                  <tr key={section.id}>
                    <td>
                      <strong>{section.course_name}</strong>
                    </td>
                    <td>{section.section_number}</td>
                    <td>{formatTermName(section.term_name)}</td>
                    <td>
                      {formatDays(section.days)}
                      <span className="d-block" dir="ltr">
                        {section.start_time?.slice(0, 5) || "--:--"} – {section.end_time?.slice(0, 5) || "--:--"}
                      </span>
                    </td>
                    <td>{section.room || "غير محدد"}</td>
                    <td>{Number(section.enrolled_count || 0)} / {section.capacity}</td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        <Button size="sm" variant="outline-secondary" onClick={() => {
                          setSelectedSection(section.id);
                          setActiveKey("students");
                        }}>عرض الطلاب</Button>
                        <Button size="sm" variant="outline-secondary" onClick={() => {
                          setSelectedSection(section.id);
                          setActiveKey("grades");
                        }}>العلامات</Button>
                        <Button size="sm" variant="outline-secondary" onClick={() => {
                          setSelectedSection(section.id);
                          setActiveKey("attendance");
                        }}>الحضور</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : (
          <p className="text-center text-muted my-4">لا توجد شُعب مخصصة لحسابك</p>
        )}
      </Card.Body>
    </Card>
  );

  const renderStudents = () => (
    <Card className="shadow-sm border-0">
      <Card.Body>
        {sectionSelector}
        {!selectedSection ? (
          <p className="text-muted mb-0">اختر شعبة لعرض طلابها.</p>
        ) : studentsLoading ? (
          <div className="od-loading"><Spinner animation="border" /></div>
        ) : students.length ? (
          <div className="od-table-scroll">
            <Table hover className="od-data-table" dir="rtl">
              <thead>
                <tr>
                  <th>الاسم الكامل</th>
                  <th>الرقم الجامعي</th>
                  <th>البريد الإلكتروني</th>
                  <th>التخصص</th>
                  <th>عدد الغيابات</th>
                </tr>
              </thead>
              <tbody>
                {students.map(student => (
                  <tr key={student.enrollment_id}>
                    <td><strong>{student.full_name}</strong></td>
                    <td>{student.student_number}</td>
                    <td><span dir="ltr" className="od-mixed-value">{student.email}</span></td>
                    <td>{student.major_name}</td>
                    <td>{student.absences}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : (
          <p className="text-center text-muted mb-0">لا يوجد طلاب مسجلون في هذه الشعبة.</p>
        )}
      </Card.Body>
    </Card>
  );

  const renderGrades = () => (
    <Card className="shadow-sm border-0">
      <Card.Body>
        {sectionSelector}
        {gradeMessage && <Alert variant={gradeMessageType}>{gradeMessage}</Alert>}
        {!selectedSection ? (
          <p className="text-muted mb-0">اختر شعبة لرصد درجات طلابها.</p>
        ) : studentsLoading ? (
          <div className="od-loading"><Spinner animation="border" /></div>
        ) : students.length ? (
          <div className="od-table-scroll">
            <Table hover className="od-data-table" dir="rtl">
              <thead>
                <tr>
                  <th>الطالب</th>
                  <th>نصفي / 40</th>
                  <th>نهائي / 60</th>
                  <th>المجموع</th>
                  <th>التقدير</th>
                  <th>النقاط</th>
                  <th>حفظ</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student, index) => (
                  <tr key={student.enrollment_id}>
                    <td>{student.full_name}</td>
                    <td>
                      <Form.Control
                        type="number" min="0" max="40" step="0.01"
                        value={student.midterm ?? ""}
                        onChange={event => updateStudent(index, "midterm", event.target.value)}
                        aria-label={`درجة النصفي: ${student.full_name}`}
                      />
                    </td>
                    <td>
                      <Form.Control
                        type="number" min="0" max="60" step="0.01"
                        value={student.final ?? ""}
                        onChange={event => updateStudent(index, "final", event.target.value)}
                        aria-label={`درجة النهائي: ${student.full_name}`}
                      />
                    </td>
                    <td>{student.total ?? "—"}</td>
                    <td>{student.letter_grade ?? "—"}</td>
                    <td>{student.grade_points ?? "—"}</td>
                    <td>
                      <Button
                        size="sm"
                        className="od-primary-action"
                        disabled={savingGradeId === student.enrollment_id}
                        onClick={() => saveGrade(student)}
                      >
                        {savingGradeId === student.enrollment_id ? "جارٍ الحفظ..." : "حفظ"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : (
          <p className="text-center text-muted mb-0">لا يوجد طلاب مسجلون في هذه الشعبة.</p>
        )}
      </Card.Body>
    </Card>
  );

  return (
    <AppShell
      userRole="instructor"
      title={pageMeta[activeKey][0]}
      description={pageMeta[activeKey][1]}
      roleLabel="مدرّس"
      userName="حساب المدرّس"
      navGroups={[{
        label: "بيانات المدرّس الشخصية",
        items: [
          { key: "sections", label: "الشعب المخصصة", icon: FaChalkboardTeacher },
          { key: "students", label: "طلاب الشعب", icon: FaUsers },
          { key: "grades", label: "إدارة العلامات", icon: FaChartBar },
          { key: "attendance", label: "الحضور والغياب", icon: FaClipboardCheck },
          { key: "profile", label: "الملف الشخصي", icon: FaUserCircle }
        ]
      }]}
      activeKey={activeKey}
      onNavigate={setActiveKey}
      onLogout={logout}
    >
      {error && <Alert variant="danger" dismissible onClose={() => setError("")}>{error}</Alert>}
      {activeKey === "sections" && renderSections()}
      {activeKey === "students" && renderStudents()}
      {activeKey === "grades" && renderGrades()}
      {activeKey === "attendance" && (
        <InstructorAttendance
          sections={sections}
          selectedSectionId={selectedSection}
          onSectionChange={setSelectedSection}
        />
      )}
      {activeKey === "profile" && <AccountProfile />}
    </AppShell>
  );
}

export default InstructorDashboard;
