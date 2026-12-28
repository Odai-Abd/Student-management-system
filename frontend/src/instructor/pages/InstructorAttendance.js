import React, { useEffect, useState } from "react";
import { Alert, Button, Card, Form, Spinner, Table } from "react-bootstrap";
import { FaSave, FaTrash } from "react-icons/fa";
import api from "../../api";
import { formatTermName } from "../../utils/displayFormatters";

const attendanceStatuses = [
  { value: "present", label: "حاضر" },
  { value: "absent", label: "غائب بدون عذر" },
  { value: "excused", label: "غائب بعذر" }
];

const getArabicError = (error, fallback) => {
  const message = error.response?.data?.message;
  return message && /[\u0600-\u06FF]/.test(message) ? message : fallback;
};

function InstructorAttendance({ sections, selectedSectionId, onSectionChange }) {
  const [students, setStudents] = useState([]);
  const [history, setHistory] = useState([]);
  const [sessionDate, setSessionDate] = useState("");
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingRecordId, setSavingRecordId] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!selectedSectionId) {
      setStudents([]);
      setHistory([]);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    setMessage("");
    Promise.all([
      api.get(`/api/instructor/sections/${selectedSectionId}/students`, { signal: controller.signal }),
      api.get(`/api/attendance/sections/${selectedSectionId}/history`, { signal: controller.signal })
    ])
      .then(([rosterResponse, historyResponse]) => {
        setStudents(rosterResponse.data
          .filter(student => student.status === "enrolled")
          .map(student => ({
            student_id: student.student_id,
            student_number: student.student_number,
            full_name: student.full_name,
            status: "",
            notes: ""
          })));
        setHistory(historyResponse.data);
      })
      .catch((requestError) => {
        if (requestError.code !== "ERR_CANCELED") {
          setLoadError(getArabicError(requestError, "تعذر تحميل بيانات الشعبة وسجلها"));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [selectedSectionId]);

  const updateStudent = (studentId, field, value) => {
    setStudents(current => current.map(student =>
      student.student_id === studentId ? { ...student, [field]: value } : student
    ));
  };

  const updateHistory = (recordId, field, value) => {
    setHistory(current => current.map(record =>
      record.id === recordId ? { ...record, [field]: value } : record
    ));
  };

  const saveAttendance = async () => {
    if (!selectedSectionId || !sessionDate) {
      setMessage("اختر الشعبة وتاريخ الجلسة أولاً");
      setMessageType("warning");
      return;
    }

    const records = students
      .filter(student => student.status)
      .map(({ student_id, status, notes }) => ({ student_id, status, notes }));
    if (!records.length) {
      setMessage("حدد حالة طالب واحد على الأقل قبل الحفظ");
      setMessageType("warning");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const sessionResponse = await api.post(
        `/api/attendance/sections/${selectedSectionId}/sessions`,
        { session_date: sessionDate, topic: topic.trim() || null }
      );
      await api.post(`/api/attendance/sessions/${sessionResponse.data.id}/records`, { records });

      const { data } = await api.get(`/api/attendance/sections/${selectedSectionId}/history`);
      setHistory(data);
      setStudents(current => current.map(student => ({ ...student, status: "", notes: "" })));
      setMessage("تم حفظ الحضور والغياب بنجاح");
      setMessageType("success");
    } catch (saveError) {
      setMessage(getArabicError(saveError, "تعذر حفظ سجل الحضور والغياب"));
      setMessageType("danger");
    } finally {
      setSaving(false);
    }
  };

  const saveHistoryRecord = async (record) => {
    setSavingRecordId(record.id);
    setMessage("");
    try {
      await api.put(`/api/attendance/records/${record.id}`, {
        status: record.status,
        notes: record.note || ""
      });
      const { data } = await api.get(`/api/attendance/sections/${selectedSectionId}/history`);
      setHistory(data);
      setMessage("تم تحديث سجل الحضور");
      setMessageType("success");
    } catch (saveError) {
      setMessage(getArabicError(saveError, "تعذر تعديل سجل الحضور"));
      setMessageType("danger");
    } finally {
      setSavingRecordId("");
    }
  };

  const deleteHistoryRecord = async (recordId) => {
    if (!window.confirm("هل تريد حذف سجل الحضور المحدد؟")) return;
    setMessage("");
    try {
      await api.delete(`/api/attendance/records/${recordId}`);
      setHistory(current => current.filter(record => record.id !== recordId));
      setMessage("تم حذف سجل الحضور");
      setMessageType("success");
    } catch (deleteError) {
      setMessage(getArabicError(deleteError, "تعذر حذف سجل الحضور"));
      setMessageType("danger");
    }
  };

  return (
    <Card className="shadow-sm border-0">
      <Card.Header className="od-table-toolbar" dir="rtl">
        <h2 className="od-toolbar-title">الحضور والغياب</h2>
        <Form.Select
          value={selectedSectionId}
          onChange={event => onSectionChange(event.target.value)}
          aria-label="اختر الشعبة لتسجيل الحضور"
          style={{ maxWidth: 420 }}
        >
          <option value="">اختر الشعبة</option>
          {sections.map(section => (
            <option key={section.id} value={section.id}>
              {section.course_name} - شعبة {section.section_number} ({formatTermName(section.term_name)})
            </option>
          ))}
        </Form.Select>
      </Card.Header>
      <Card.Body>
        {message && <Alert variant={messageType}>{message}</Alert>}
        {loadError && <Alert variant="danger">{loadError}</Alert>}
        {!selectedSectionId ? (
          <p className="text-muted mb-0">لا توجد شُعب متاحة لتسجيل الحضور.</p>
        ) : loading ? (
          <div className="od-loading"><Spinner animation="border" /></div>
        ) : (
          <>
            <div className="d-flex flex-wrap gap-3 align-items-end mb-4" dir="rtl">
              <Form.Group style={{ minWidth: 180 }}>
                <Form.Label>تاريخ الجلسة</Form.Label>
                <Form.Control
                  type="date"
                  value={sessionDate}
                  onChange={event => setSessionDate(event.target.value)}
                  required
                />
              </Form.Group>
              <Form.Group className="flex-grow-1" style={{ minWidth: 220 }}>
                <Form.Label>موضوع المحاضرة</Form.Label>
                <Form.Control
                  value={topic}
                  onChange={event => setTopic(event.target.value)}
                  placeholder="موضوع المحاضرة (اختياري)"
                />
              </Form.Group>
            </div>

            <h3 className="h6 mb-3">تسجيل حالة كل طالب</h3>
            {students.length ? (
              <>
                <div className="od-table-scroll">
                  <Table hover className="od-data-table" dir="rtl">
                    <thead>
                      <tr><th>الطالب</th><th>الرقم الجامعي</th><th>الحالة</th><th>ملاحظات</th></tr>
                    </thead>
                    <tbody>
                      {students.map(student => (
                        <tr key={student.student_id}>
                          <td><strong>{student.full_name}</strong></td>
                          <td>{student.student_number}</td>
                          <td>
                            <Form.Select
                              value={student.status}
                              onChange={event => updateStudent(student.student_id, "status", event.target.value)}
                              aria-label={`حالة حضور ${student.full_name}`}
                            >
                              <option value="">اختر الحالة</option>
                              {attendanceStatuses.map(option => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                              ))}
                            </Form.Select>
                          </td>
                          <td>
                            <Form.Control
                              value={student.notes}
                              onChange={event => updateStudent(student.student_id, "notes", event.target.value)}
                              placeholder="اختياري"
                              aria-label={`ملاحظات ${student.full_name}`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
                <Button
                  className="od-primary-action mt-3"
                  onClick={saveAttendance}
                  disabled={saving}
                >
                  <FaSave /> {saving ? "جارٍ الحفظ..." : "حفظ الحضور والغياب"}
                </Button>
              </>
            ) : (
              <p className="text-muted">لا يوجد طلاب مسجلون في هذه الشعبة.</p>
            )}

            <hr className="my-4" />
            <h3 className="h6 mb-3">سجل الجلسات والحضور السابقة</h3>
            {history.length ? (
              <div className="od-table-scroll">
                <Table hover className="od-data-table" dir="rtl">
                  <thead>
                    <tr>
                      <th>التاريخ</th>
                      <th>الطالب</th>
                      <th>الموضوع</th>
                      <th>الحالة</th>
                      <th>ملاحظات</th>
                      <th>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map(record => (
                      <tr key={record.id}>
                        <td dir="ltr">{String(record.session_date).slice(0, 10)}</td>
                        <td>
                          <strong>{record.full_name}</strong>
                          <span className="d-block text-muted">{record.student_number}</span>
                        </td>
                        <td>{record.topic || "—"}</td>
                        <td>
                          <Form.Select
                            value={record.status}
                            onChange={event => updateHistory(record.id, "status", event.target.value)}
                            aria-label={`تعديل حالة ${record.full_name}`}
                          >
                            {attendanceStatuses.map(option => (
                              <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                          </Form.Select>
                        </td>
                        <td>
                          <Form.Control
                            value={record.note || ""}
                            onChange={event => updateHistory(record.id, "note", event.target.value)}
                            aria-label={`تعديل ملاحظات ${record.full_name}`}
                          />
                        </td>
                        <td>
                          <div className="d-flex gap-2">
                            <Button
                              size="sm"
                              className="od-primary-action"
                              disabled={savingRecordId === record.id}
                              onClick={() => saveHistoryRecord(record)}
                            >
                              <FaSave /> حفظ
                            </Button>
                            <Button
                              size="sm"
                              variant="outline-danger"
                              onClick={() => deleteHistoryRecord(record.id)}
                              aria-label={`حذف سجل ${record.full_name}`}
                            >
                              <FaTrash />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <p className="text-muted mb-0">لا توجد سجلات حضور سابقة لهذه الشعبة.</p>
            )}
          </>
        )}
      </Card.Body>
    </Card>
  );
}

export default InstructorAttendance;
