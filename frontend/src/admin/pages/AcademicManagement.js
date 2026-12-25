import React, { useCallback, useEffect, useState } from "react";
import { Card, Container, Form, Button, Table, Row, Col } from "react-bootstrap";
import api from "../../api";

const emptyDepartment = { name: "", code: "" };
const emptyMajor = { department_id: "", name: "", code: "", total_credits_required: "" };
const emptyTerm = { name: "", start_date: "", end_date: "", is_active: false };
const emptySection = { course_id: "", term_id: "", instructor_id: "", section_number: "", days: "", start_time: "", end_time: "", room: "", capacity: "" };
const emptyPrerequisite = { course_id: "", prerequisite_course_id: "" };

const resourceLabels = {
  departments: "الأقسام",
  majors: "التخصصات",
  terms: "الفصول",
  sections: "الشُعب",
  course_prerequisites: "المتطلبات السابقة"
};

const columnLabels = {
  id: "المعرف",
  name: "الاسم",
  code: "الرمز",
  department_id: "القسم",
  department_name: "القسم",
  total_credits_required: "الساعات المطلوبة",
  start_date: "تاريخ البداية",
  end_date: "تاريخ النهاية",
  is_active: "نشط",
  course_id: "المادة",
  course_code: "رمز المادة",
  term_id: "الفصل",
  term_name: "الفصل",
  instructor_id: "المدرّس",
  instructor_name: "المدرّس",
  section_number: "رقم الشعبة",
  days: "الأيام",
  start_time: "وقت البداية",
  end_time: "وقت النهاية",
  room: "القاعة",
  capacity: "السعة",
  prerequisite_course_id: "المادة السابقة",
  prerequisite_course_code: "رمز المادة السابقة",
  course_name: "المادة",
  seats_display: "المقاعد"
};

const formatValue = (key, value) => {
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if ((key === "start_date" || key === "end_date") && value) {
    return String(value).slice(0, 10);
  }
  if ((key === "start_time" || key === "end_time") && value) {
    return String(value).slice(0, 5);
  }
  if (key === "days" && value) {
    const dayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    if (Array.isArray(value)) {
      return value.map(day => dayNames[Number(day) - 1] || day).join("، ");
    }
    if (/^\d+$/.test(String(value))) {
      const days = String(value).split("").map(Number);
      return days.map(day => dayNames[day - 1] || day).join("، ");
    }
  }
  return String(value ?? "");
};

const visibleTableKeys = (row) => {
  if (!row) return [];
  const hidden = new Set([
    "id",
    "deleted_at",
    "course_id",
    "term_id",
    "instructor_id",
    "department_id",
    "capacity",
    "enrolled_count",
    "prerequisite_course_id"
  ]);
  return Object.keys(row).filter(key => !hidden.has(key));
};

function AcademicManagement({
  initialResource = "departments",
  allowedResources
}) {
  const resources = allowedResources || [
    "departments",
    "majors",
    "terms",
    "sections",
    "course_prerequisites"
  ];
  const [active, setActive] = useState(
    resources.includes(initialResource) ? initialResource : resources[0]
  );
  const [lookup, setLookup] = useState({ departments: [], majors: [], terms: [], courses: [], instructors: [] });
  const [rows, setRows] = useState([]);
  const [department, setDepartment] = useState(emptyDepartment);
  const [major, setMajor] = useState(emptyMajor);
  const [term, setTerm] = useState(emptyTerm);
  const [section, setSection] = useState(emptySection);
  const [prerequisite, setPrerequisite] = useState(emptyPrerequisite);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const loadLookup = useCallback(async () => {
    const response = await api.get("/api/admin/academic/lookup");
    setLookup(response.data);
  }, []);

  const loadRows = useCallback(async (resource = active) => {
    const response = await api.get(`/api/admin/academic/${resource}`);
    setRows(response.data);
  }, [active]);

  useEffect(() => {
    loadLookup();
  }, [loadLookup]);

  useEffect(() => {
    loadRows(active);
  }, [active, loadRows]);

  const submit = async (event) => {
    event.preventDefault();
    setActionMessage("");
    setActionError("");
    if (active === "sections") {
      if (!section.course_id) {
        setActionError("المادة مطلوبة لإنشاء الشعبة");
        return;
      }
      if (!section.term_id) {
        setActionError("الفصل الدراسي مطلوب لإنشاء الشعبة");
        return;
      }
      if (!section.section_number.trim()) {
        setActionError("رقم الشعبة مطلوب");
        return;
      }
      if (!section.capacity || Number(section.capacity) <= 0) {
        setActionError("سعة الشعبة يجب أن تكون رقماً أكبر من صفر");
        return;
      }
      if (section.start_time && section.end_time && section.end_time <= section.start_time) {
        setActionError("وقت نهاية الشعبة يجب أن يكون بعد وقت بدايتها");
        return;
      }
    }
    const payload =
      active === "departments" ? department :
      active === "majors" ? major :
      active === "terms" ? term :
      active === "sections" ? section :
      prerequisite;
    try {
      await api.post(`/api/admin/academic/${active}`, payload);
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
        "تعذر تنفيذ العملية"
      );
      return;
    }
    if (active === "departments") setDepartment(emptyDepartment);
    if (active === "majors") setMajor(emptyMajor);
    if (active === "terms") setTerm(emptyTerm);
    if (active === "sections") setSection(emptySection);
    if (active === "course_prerequisites") setPrerequisite(emptyPrerequisite);
    await loadLookup();
    await loadRows(active);
  };

  const remove = async (row) => {
    const id = active === "course_prerequisites"
      ? `${row.course_id}/${row.prerequisite_course_id}`
      : row.id;
    if (!window.confirm(`هل تريد أرشفة هذا السجل من ${resourceLabels[active]}؟`)) return;
    setActionMessage("");
    setActionError("");
    try {
      const response = await api.delete(`/api/admin/academic/${active}/${id}`);
      setActionMessage(response.data.message);
      await loadRows(active);
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
        "تعذر أرشفة السجل بسبب ارتباطات أو مشكلة في الخادم"
      );
    }
  };

  return (
    <Container fluid>
      <Card className="shadow-sm">
        <Card.Header className="d-flex gap-2 flex-wrap">
          {resources.map((resource) => (
            <Button key={resource} size="sm" variant={active === resource ? "primary" : "outline-primary"} onClick={() => setActive(resource)}>
              {resourceLabels[resource]}
            </Button>
          ))}
        </Card.Header>
        <Card.Body>
          {(actionMessage || actionError) && (
            <div className={actionError ? "alert alert-danger" : "alert alert-success"} role="alert">
              {actionError || actionMessage}
            </div>
          )}
          <Form onSubmit={submit}>
            {active === "departments" && (
              <Row>
                <Col><Form.Control placeholder="اسم القسم" value={department.name} onChange={e => setDepartment({ ...department, name: e.target.value })} /></Col>
                <Col><Form.Control placeholder="رمز القسم" value={department.code} onChange={e => setDepartment({ ...department, code: e.target.value })} /></Col>
              </Row>
            )}
            {active === "majors" && (
              <Row className="g-2">
                <Col><Form.Select value={major.department_id} onChange={e => setMajor({ ...major, department_id: e.target.value })}><option value="">اختر القسم</option>{lookup.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</Form.Select></Col>
                <Col><Form.Control placeholder="اسم التخصص" value={major.name} onChange={e => setMajor({ ...major, name: e.target.value })} /></Col>
                <Col><Form.Control placeholder="رمز التخصص" value={major.code} onChange={e => setMajor({ ...major, code: e.target.value })} /></Col>
                <Col><Form.Control type="number" placeholder="الساعات المطلوبة" value={major.total_credits_required} onChange={e => setMajor({ ...major, total_credits_required: e.target.value })} /></Col>
              </Row>
            )}
            {active === "terms" && (
              <Row className="g-2">
                <Col><Form.Control placeholder="اسم الفصل" value={term.name} onChange={e => setTerm({ ...term, name: e.target.value })} /></Col>
                <Col><Form.Control type="date" value={term.start_date} onChange={e => setTerm({ ...term, start_date: e.target.value })} /></Col>
                <Col><Form.Control type="date" value={term.end_date} onChange={e => setTerm({ ...term, end_date: e.target.value })} /></Col>
                <Col><Form.Check label="نشط" checked={term.is_active} onChange={e => setTerm({ ...term, is_active: e.target.checked })} /></Col>
              </Row>
            )}
            {active === "sections" && (
              <Row className="g-2">
                <Col><Form.Select value={section.course_id} onChange={e => setSection({ ...section, course_id: e.target.value })}><option value="">اختر المادة</option>{lookup.courses.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}</Form.Select></Col>
                <Col><Form.Select value={section.term_id} onChange={e => setSection({ ...section, term_id: e.target.value })}><option value="">اختر الفصل</option>{lookup.terms.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Form.Select></Col>
                <Col><Form.Select value={section.instructor_id} onChange={e => setSection({ ...section, instructor_id: e.target.value })}><option value="">اختر المدرّس</option>{lookup.instructors.map(i => <option key={i.id} value={i.id}>{i.full_name}</option>)}</Form.Select></Col>
                <Col><Form.Control placeholder="رقم الشعبة" value={section.section_number} onChange={e => setSection({ ...section, section_number: e.target.value })} /></Col>
                <Col><Form.Control placeholder="الأيام" value={section.days} onChange={e => setSection({ ...section, days: e.target.value })} /></Col>
                <Col><Form.Control type="time" value={section.start_time} onChange={e => setSection({ ...section, start_time: e.target.value })} /></Col>
                <Col><Form.Control type="time" value={section.end_time} onChange={e => setSection({ ...section, end_time: e.target.value })} /></Col>
                <Col><Form.Control placeholder="القاعة" value={section.room} onChange={e => setSection({ ...section, room: e.target.value })} /></Col>
                <Col><Form.Control type="number" placeholder="السعة" value={section.capacity} onChange={e => setSection({ ...section, capacity: e.target.value })} /></Col>
              </Row>
            )}
            {active === "course_prerequisites" && (
              <Row>
                <Col>
                  <Form.Select
                    value={prerequisite.course_id}
                    onChange={e => setPrerequisite({
                      course_id: e.target.value,
                      prerequisite_course_id: ""
                    })}
                  >
                    <option value="">اختر المادة</option>
                    {lookup.courses.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.code} - {c.name || "مادة بلا اسم"} ({c.credits || 0} س)
                      </option>
                    ))}
                  </Form.Select>
                </Col>
                <Col>
                  <Form.Select
                    value={prerequisite.prerequisite_course_id}
                    disabled={!prerequisite.course_id}
                    onChange={e => setPrerequisite({
                      ...prerequisite,
                      prerequisite_course_id: e.target.value
                    })}
                  >
                    <option value="">اختر المادة السابقة</option>
                    {lookup.courses
                      .filter(c => c.id !== prerequisite.course_id)
                      .map(c => (
                        <option key={c.id} value={c.id}>
                          {c.code} - {c.name || "مادة بلا اسم"} ({c.credits || 0} س)
                        </option>
                      ))}
                  </Form.Select>
                </Col>
              </Row>
            )}
            <Button type="submit" className="mt-3" size="sm">إضافة</Button>
          </Form>

          <Table responsive striped bordered className="mt-3">
            <thead><tr>{visibleTableKeys(rows[0]).map(key => <th key={key}>{columnLabels[key] || key}</th>)}<th>الإجراءات</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.id || `${row.course_id}-${row.prerequisite_course_id}`}>{visibleTableKeys(row).map(key => <td key={key}>{formatValue(key, row[key])}</td>)}<td><Button size="sm" variant="warning" onClick={() => remove(row)}>أرشفة / تعطيل</Button></td></tr>)}</tbody>
          </Table>
        </Card.Body>
      </Card>
    </Container>
  );
}

export default AcademicManagement;
