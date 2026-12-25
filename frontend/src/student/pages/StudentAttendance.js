import React, { useEffect, useState } from "react";
import { Card, Table, Spinner } from "react-bootstrap";
import { FaCalendarCheck } from "react-icons/fa";
import Cookies from "js-cookie";
import api from "../../api";

function StudentAttendance() {
  const [studentId, setStudentId] = useState(Cookies.get("student_id") || "");
  const [summary, setSummary] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        let id = studentId;
        if (!id) {
          const me = await api.get("/api/auth/me");
          id = me.data?.user?.student_id;
          if (id) Cookies.set("student_id", id, { expires: 7, path: "/" });
        }
        if (!id) return;
        setStudentId(id);
        const response = await api.get(`/api/attendance/students/${id}/summary`);
        setSummary(response.data.summary || []);
        setRecords(response.data.records || []);
      } catch (error) {
        console.error("Error loading attendance", error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [studentId]);

  const counts = Object.fromEntries(summary.map(item => [item.status, Number(item.count)]));
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const compliance = total
    ? Math.round(((counts.present || 0) + (counts.excused || 0)) / total * 100)
    : 100;

  if (loading) return <div className="od-loading"><Spinner animation="border" /></div>;

  return (
    <>
      <div className="od-kpi-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <Card className="od-kpi-card"><div><span>نسبة الالتزام</span><strong>{compliance}%</strong></div><FaCalendarCheck /></Card>
        <Card className="od-kpi-card"><div><span>حضور</span><strong>{counts.present || 0}</strong></div></Card>
        <Card className="od-kpi-card"><div><span>غياب بعذر</span><strong>{counts.excused || 0}</strong></div></Card>
      </div>
      {compliance < 75 && (
        <div className="alert alert-warning">نسبة الالتزام أقل من 75%؛ يرجى مراجعة شؤون القبول والتسجيل.</div>
      )}
      <Card className="shadow-sm border-0">
        <Card.Header>سجل الحضور والغياب</Card.Header>
        <Card.Body className="p-0">
          <div className="od-table-scroll">
            <Table hover className="od-data-table" dir="rtl">
              <thead><tr><th>المادة</th><th>التاريخ</th><th>الحالة</th><th>الملاحظة</th></tr></thead>
              <tbody>
                {records.map((record, index) => (
                  <tr key={`${record.session_date}-${index}`}>
                    <td>{record.course_code} - {record.course_name}</td>
                    <td dir="ltr" className="unicode-bidi-isolate">{record.session_date}</td>
                    <td><span className={`od-status-badge ${record.status === "present" ? "is-active" : "is-inactive"}`}>
                      {record.status === "present" ? "حاضر" : record.status === "absent" ? "غائب" : "بعذر"}
                    </span></td>
                    <td>{record.note || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Card.Body>
      </Card>
    </>
  );
}

export default StudentAttendance;
