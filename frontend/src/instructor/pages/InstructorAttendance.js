import React, { useEffect, useState } from "react";
import { Card, Form, Button, Table, Spinner } from "react-bootstrap";
import { FaPlus, FaSave } from "react-icons/fa";
import api from "../../api";

function InstructorAttendance({ sections }) {
  const [selected, setSelected] = useState("");
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState("");
  const [students, setStudents] = useState([]);
  const [sessionDate, setSessionDate] = useState("");
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const loadSessions = async (sectionId) => {
    if (!sectionId) return;
    const response = await api.get(`/api/attendance/sections/${sectionId}/sessions`);
    setSessions(response.data);
  };

  useEffect(() => {
    setSelected(sections[0]?.id || "");
  }, [sections]);

  useEffect(() => {
    if (selected) loadSessions(selected);
  }, [selected]);

  const openSession = async () => {
    if (!selected || !sessionDate) return;
    setLoading(true);
    try {
      const created = await api.post(`/api/attendance/sections/${selected}/sessions`, {
        session_date: sessionDate,
        topic
      });
      setSessionId(created.data.id);
      await loadSessions(selected);
      const roster = await api.get(`/api/instructor/sections/${selected}/students`);
      setStudents(roster.data.map(student => ({
        student_id: student.student_id,
        full_name: student.full_name,
        status: "present",
        note: ""
      })));
      setMessage("تم فتح جلسة المحاضرة");
    } catch (error) {
      setMessage(error.response?.data?.message || "تعذر إنشاء الجلسة");
    } finally {
      setLoading(false);
    }
  };

  const loadRecords = async (id) => {
    setSessionId(id);
    setLoading(true);
    try {
      const [rosterResponse, recordsResponse] = await Promise.all([
        api.get(`/api/instructor/sections/${selected}/students`),
        api.get(`/api/attendance/sessions/${id}/records`)
      ]);
      const records = new Map(recordsResponse.data.map(record => [record.student_id, record]));
      setStudents(rosterResponse.data.map(student => ({
        student_id: student.student_id,
        full_name: student.full_name,
        status: records.get(student.student_id)?.status || "present",
        note: records.get(student.student_id)?.note || ""
      })));
    } catch (error) {
      setMessage(error.response?.data?.message || "تعذر تحميل الحضور");
    } finally {
      setLoading(false);
    }
  };

  const saveAttendance = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      await api.post(`/api/attendance/sessions/${sessionId}/records`, {
        records: students.map(({ student_id, status, note }) => ({ student_id, status, note }))
      });
      setMessage("تم حفظ سجل الحضور");
    } catch (error) {
      setMessage(error.response?.data?.message || "تعذر حفظ الحضور");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="shadow-sm border-0">
      <Card.Header className="od-table-toolbar">
        <h5 className="od-toolbar-title">الحضور والغياب</h5>
        <Form.Select
          className="od-toolbar-search"
          value={selected}
          onChange={e => setSelected(e.target.value)}
          style={{ maxWidth: 360 }}
        >
          <option value="">اختر الشعبة</option>
          {sections.map(section => (
            <option key={section.id} value={section.id}>
              {section.course_code} - {section.section_number}
            </option>
          ))}
        </Form.Select>
      </Card.Header>
      <Card.Body>
        {message && <div className="alert alert-info">{message}</div>}
        <div className="d-flex flex-wrap gap-3 align-items-end mb-3">
          <Form.Group style={{ minWidth: 180 }}>
            <Form.Label>تاريخ الجلسة</Form.Label>
            <Form.Control type="date" value={sessionDate} onChange={e => setSessionDate(e.target.value)} />
          </Form.Group>
          <Form.Group className="flex-grow-1" style={{ minWidth: 220 }}>
            <Form.Label>موضوع المحاضرة</Form.Label>
            <Form.Control value={topic} onChange={e => setTopic(e.target.value)} placeholder="عنوان مختصر" />
          </Form.Group>
          <Button className="od-primary-action" onClick={openSession}>
            <FaPlus /> فتح جلسة
          </Button>
        </div>

        {sessions.length > 0 && (
          <Form.Group className="mb-3">
            <Form.Label>الجلسة المحفوظة</Form.Label>
            <Form.Select value={sessionId} onChange={e => loadRecords(e.target.value)}>
              <option value="">اختر جلسة</option>
              {sessions.map(session => (
                <option key={session.id} value={session.id}>
                  {session.session_date} - {session.topic || "محاضرة"}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
        )}

        {loading ? (
          <div className="od-loading"><Spinner animation="border" /></div>
        ) : students.length > 0 ? (
          <>
            <div className="od-table-scroll">
              <Table hover className="od-data-table" dir="rtl">
                <thead><tr><th>الطالب</th><th>الحالة</th><th>ملاحظة</th></tr></thead>
                <tbody>
                  {students.map((student, index) => (
                    <tr key={student.student_id}>
                      <td><strong>{student.full_name}</strong></td>
                      <td>
                        <Form.Select
                          value={student.status}
                          onChange={e => setStudents(current => current.map((item, i) =>
                            i === index ? { ...item, status: e.target.value } : item
                          ))}
                        >
                          <option value="present">حاضر</option>
                          <option value="absent">غائب</option>
                          <option value="excused">بعذر</option>
                        </Form.Select>
                      </td>
                      <td>
                        <Form.Control
                          value={student.note}
                          onChange={e => setStudents(current => current.map((item, i) =>
                            i === index ? { ...item, note: e.target.value } : item
                          ))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <Button className="od-primary-action mt-3" onClick={saveAttendance}>
              <FaSave /> حفظ الحضور
            </Button>
          </>
        ) : null}
      </Card.Body>
    </Card>
  );
}

export default InstructorAttendance;
