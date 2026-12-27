import React, { useCallback, useEffect, useState } from "react";
import { Card, Container, Form, Button, Table, Row, Col } from "react-bootstrap";
import { FaArchive, FaPlus } from "react-icons/fa";
import api from "../../api";

const emptyDepartment = { name: "", code: "" };
const emptyMajor = { department_id: "", name: "", code: "", total_credits_required: "" };
const emptyTerm = { name: "", start_date: "", end_date: "", is_active: false };
const emptySection = { course_id: "", term_id: "", instructor_id: "", section_number: "", days: "", start_time: "", end_time: "", room: "", capacity: "" };
const emptyPrerequisite = { course_id: "", prerequisite_course_id: "" };
const sectionWeekdays = [
  { value: "1", label: "الأحد" },
  { value: "2", label: "الاثنين" },
  { value: "3", label: "الثلاثاء" },
  { value: "4", label: "الأربعاء" },
  { value: "5", label: "الخميس" },
  { value: "6", label: "الجمعة" },
  { value: "7", label: "السبت" }
];
const sectionDayCodes = Object.fromEntries(
  sectionWeekdays.map(day => [day.label, day.value])
);

const getSectionDayCodes = (days) => {
  const raw = String(days ?? "").trim();
  if (!raw || raw === "غير محدد") return "";
  if (/^[1-7](,[1-7])*$/.test(raw)) return raw;

  const codes = raw
    .split(/[,\u060C;؛/\\|\s-]+/)
    .map(day => sectionDayCodes[day])
    .filter(Boolean);
  return [...new Set(codes)]
    .sort((left, right) => Number(left) - Number(right))
    .join(",");
};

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
  prerequisite_code: "رمز المتطلب السابق",
  prerequisite_name: "اسم المتطلب السابق",
  prerequisite_course_name: "اسم المتطلب السابق",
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
  const [customDaySelection, setCustomDaySelection] = useState("");
  const [prerequisite, setPrerequisite] = useState(emptyPrerequisite);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [editingTermId, setEditingTermId] = useState(null);
  const [editedTerm, setEditedTerm] = useState(null);
  const [editingSectionId, setEditingSectionId] = useState(null);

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
      if (!section.days) {
        setActionError("يرجى اختيار أيام الدوام للشعبة");
        return;
      }
      if (!section.start_time || !section.end_time) {
        setActionError("يرجى تحديد وقت بداية المحاضرة ونهايتها");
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
      if (active === "sections" && editingSectionId) {
        await api.put(`/api/admin/academic/sections/${editingSectionId}`, payload);
        setActionMessage("تم تحديث الشعبة بنجاح");
      } else {
        await api.post(`/api/admin/academic/${active}`, payload);
      }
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
    if (active === "sections") {
      setSection(emptySection);
      setCustomDaySelection("");
      setEditingSectionId(null);
    }
    if (active === "course_prerequisites") setPrerequisite(emptyPrerequisite);
    await loadLookup();
    await loadRows(active);
  };

  const startEditingSection = (row) => {
    const days = getSectionDayCodes(row.days);
    setSection({
      course_id: row.course_id,
      term_id: row.term_id,
      term_name: row.term_name,
      instructor_id: row.instructor_id || "",
      instructor_name: row.instructor_name,
      section_number: row.section_number,
      days,
      start_time: row.start_time ? String(row.start_time).slice(0, 5) : "",
      end_time: row.end_time ? String(row.end_time).slice(0, 5) : "",
      room: row.room || "",
      capacity: String(row.capacity)
    });
    setCustomDaySelection(days === "1,3,5" || days === "2,4" ? "" : "custom");
    setEditingSectionId(row.id);
    setActionError("");
    setActionMessage("");
  };

  const cancelEditingSection = () => {
    setSection(emptySection);
    setCustomDaySelection("");
    setEditingSectionId(null);
  };

  const startEditingTerm = (row) => {
    setEditingTermId(row.id);
    setEditedTerm({
      name: row.name,
      start_date: String(row.start_date).slice(0, 10),
      end_date: String(row.end_date).slice(0, 10),
      is_active: Boolean(row.is_active)
    });
    setActionError("");
    setActionMessage("");
  };

  const saveEditedTerm = async () => {
    if (!editedTerm.name.trim() || !editedTerm.start_date || !editedTerm.end_date) {
      setActionError("يرجى إدخال اسم الفصل وتاريخي البداية والنهاية");
      return;
    }
    if (editedTerm.end_date < editedTerm.start_date) {
      setActionError("تاريخ نهاية الفصل يجب أن يكون بعد تاريخ بدايته");
      return;
    }

    try {
      const response = await api.put(
        `/api/admin/academic/terms/${editingTermId}`,
        editedTerm
      );
      setActionMessage(response.data.message || "تم تحديث الفصل بنجاح");
      setEditingTermId(null);
      setEditedTerm(null);
      await loadRows("terms");
    } catch (error) {
      setActionError(error.response?.data?.message || "تعذر تحديث الفصل");
    }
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
        {resources.length > 1 && (
          <Card.Header className="d-flex gap-2 flex-wrap">
            {resources.map((resource) => (
              <Button key={resource} size="sm" variant={active === resource ? "primary" : "outline-primary"} onClick={() => setActive(resource)}>
                {resourceLabels[resource]}
              </Button>
            ))}
          </Card.Header>
        )}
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
                <Col>
                  <Form.Select value={section.term_id} onChange={e => setSection({ ...section, term_id: e.target.value })}>
                    <option value="">اختر الفصل</option>
                    {section.term_id && !lookup.terms.some(termOption => termOption.id === section.term_id) && (
                      <option value={section.term_id}>{section.term_name || "فصل غير نشط"}</option>
                    )}
                    {lookup.terms.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Form.Select>
                </Col>
                <Col>
                  <Form.Select value={section.instructor_id} onChange={e => setSection({ ...section, instructor_id: e.target.value })}>
                    <option value="">اختر المدرّس</option>
                    {section.instructor_id && !lookup.instructors.some(instructor => instructor.id === section.instructor_id) && (
                      <option value={section.instructor_id}>{section.instructor_name || "مدرّس غير نشط"}</option>
                    )}
                    {lookup.instructors.map(i => <option key={i.id} value={i.id}>{i.full_name}</option>)}
                  </Form.Select>
                </Col>
                <Col><Form.Control placeholder="رقم الشعبة" value={section.section_number} onChange={e => setSection({ ...section, section_number: e.target.value })} /></Col>
                <Col xs={12}>
                  <Form.Label>أيام الدوام</Form.Label>
                  <div className="d-flex flex-wrap gap-2 mb-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={section.days === "1,3,5" ? "primary" : "outline-primary"}
                      onClick={() => {
                        setSection({ ...section, days: "1,3,5" });
                        setCustomDaySelection("");
                      }}
                    >
                      الأحد، الثلاثاء، الخميس
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={section.days === "2,4" ? "primary" : "outline-primary"}
                      onClick={() => {
                        setSection({ ...section, days: "2,4" });
                        setCustomDaySelection("");
                      }}
                    >
                      الاثنين، الأربعاء
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={customDaySelection === "custom" ? "secondary" : "outline-secondary"}
                      onClick={() => {
                        setSection({ ...section, days: "" });
                        setCustomDaySelection("custom");
                      }}
                    >
                      اختيار أيام أخرى
                    </Button>
                  </div>
                  {customDaySelection === "custom" && (
                    <div className="d-flex flex-wrap gap-3">
                      {sectionWeekdays.map(day => {
                        const selectedDays = section.days.split(",").filter(Boolean);
                        return (
                          <Form.Check
                            key={day.value}
                            inline
                            type="checkbox"
                            id={`section-day-${day.value}`}
                            label={day.label}
                            checked={selectedDays.includes(day.value)}
                            onChange={event => {
                              const nextDays = new Set(selectedDays);
                              if (event.target.checked) nextDays.add(day.value);
                              else nextDays.delete(day.value);
                              setSection({
                                ...section,
                                days: sectionWeekdays
                                  .map(item => item.value)
                                  .filter(value => nextDays.has(value))
                                  .join(",")
                              });
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </Col>
                <Col>
                  <Form.Group>
                    <Form.Label htmlFor="section-start-time">وقت بداية المحاضرة</Form.Label>
                    <Form.Control id="section-start-time" type="time" value={section.start_time} onChange={e => setSection({ ...section, start_time: e.target.value })} />
                  </Form.Group>
                </Col>
                <Col>
                  <Form.Group>
                    <Form.Label htmlFor="section-end-time">وقت نهاية المحاضرة</Form.Label>
                    <Form.Control id="section-end-time" type="time" value={section.end_time} onChange={e => setSection({ ...section, end_time: e.target.value })} />
                  </Form.Group>
                </Col>
                <Col><Form.Control placeholder="القاعة" value={section.room} onChange={e => setSection({ ...section, room: e.target.value })} /></Col>
                <Col><Form.Control type="number" placeholder="السعة" value={section.capacity} onChange={e => setSection({ ...section, capacity: e.target.value })} /></Col>
              </Row>
            )}
            {active === "course_prerequisites" && (
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group>
                    <Form.Label htmlFor="prereq-course-select">المادة</Form.Label>
                    <Form.Select
                      id="prereq-course-select"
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
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group>
                    <Form.Label htmlFor="prereq-required-select">المتطلب السابق</Form.Label>
                    <Form.Select
                      id="prereq-required-select"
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
                  </Form.Group>
                </Col>
              </Row>
            )}
            <div className="d-flex align-items-center gap-2 mt-3">
              <Button type="submit" variant="primary">
                <FaPlus aria-hidden="true" />
                <span>{active === "sections" && editingSectionId ? "حفظ تعديل الشعبة" : "إضافة"}</span>
              </Button>
              {active === "sections" && editingSectionId && (
                <Button type="button" variant="secondary" onClick={cancelEditingSection}>
                  إلغاء التعديل
                </Button>
              )}
            </div>
          </Form>

          <Table responsive striped bordered className="mt-3">
            <thead><tr>{visibleTableKeys(rows[0]).map(key => <th key={key}>{columnLabels[key] || key}</th>)}<th>الإجراءات</th></tr></thead>
            <tbody>
              {rows.map(row => {
                const isEditingTerm = active === "terms" && editingTermId === row.id;
                return (
                  <tr key={row.id || `${row.course_id}-${row.prerequisite_course_id}`}>
                    {visibleTableKeys(row).map(key => (
                      <td key={key}>
                        {isEditingTerm && editedTerm ? (
                          key === "is_active" ? (
                            <Form.Check
                              label="نشط"
                              checked={editedTerm.is_active}
                              onChange={event => setEditedTerm({
                                ...editedTerm,
                                is_active: event.target.checked
                              })}
                            />
                          ) : (
                            <Form.Control
                              type={key === "start_date" || key === "end_date" ? "date" : "text"}
                              value={editedTerm[key] ?? ""}
                              onChange={event => setEditedTerm({
                                ...editedTerm,
                                [key]: event.target.value
                              })}
                              aria-label={columnLabels[key] || key}
                            />
                          )
                        ) : formatValue(key, row[key])}
                      </td>
                    ))}
                    <td>
                      {isEditingTerm ? (
                        <div className="d-flex gap-2">
                          <Button size="sm" onClick={saveEditedTerm}>حفظ التعديل</Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setEditingTermId(null);
                              setEditedTerm(null);
                            }}
                          >
                            إلغاء
                          </Button>
                        </div>
                      ) : (
                        <div className="d-flex gap-2">
                          {active === "terms" && (
                            <Button size="sm" variant="outline-primary" onClick={() => startEditingTerm(row)}>
                              تعديل
                            </Button>
                          )}
                          {active === "sections" && (
                            <Button size="sm" variant="outline-primary" onClick={() => startEditingSection(row)}>
                              تعديل
                            </Button>
                          )}
                          <Button size="sm" variant="warning" onClick={() => remove(row)}>
                            <FaArchive aria-hidden="true" />
                            <span>أرشفة / تعطيل</span>
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    </Container>
  );
}

export default AcademicManagement;
