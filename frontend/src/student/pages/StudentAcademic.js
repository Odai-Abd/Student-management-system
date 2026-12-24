import React, { useEffect, useState } from "react";
import { Card, Row, Col, Table, Button, Form } from "react-bootstrap";
import api from "../../api";

function StudentAcademic() {
  const [profile, setProfile] = useState({ phone: "", address: "" });
  const [gpa, setGpa] = useState({ term_gpa: 0, cgpa: 0 });
  const [sections, setSections] = useState([]);

  const load = async () => {
    const [profileResponse, gpaResponse, sectionsResponse] = await Promise.all([
      api.get("/api/student/me/profile"),
      api.get("/api/student/me/gpa"),
      api.get("/api/student/available-sections")
    ]);
    setProfile(profileResponse.data);
    setGpa(gpaResponse.data);
    setSections(sectionsResponse.data);
  };

  useEffect(() => { load(); }, []);

  const saveProfile = async () => {
    await api.put("/api/student/me/profile", {
      phone: profile.phone,
      address: profile.address
    });
  };

  const enroll = async (sectionId) => {
    await api.post(`/api/student/sections/${sectionId}/enroll`);
    await load();
  };

  const drop = async (sectionId) => {
    await api.delete(`/api/student/sections/${sectionId}/enroll`);
    await load();
  };

  return (
    <>
      <Row className="mb-3">
        <Col md={6}><Card className="text-center"><Card.Body><h6>Term GPA</h6><h2>{Number(gpa.term_gpa).toFixed(2)}</h2></Card.Body></Card></Col>
        <Col md={6}><Card className="text-center"><Card.Body><h6>CGPA</h6><h2>{Number(gpa.cgpa).toFixed(2)}</h2></Card.Body></Card></Col>
      </Row>

      <Card className="mb-3">
        <Card.Header>Editable Profile</Card.Header>
        <Card.Body>
          <Row className="g-2">
            <Col md={4}><Form.Control value={profile.phone || ""} placeholder="Phone" onChange={e => setProfile({ ...profile, phone: e.target.value })} /></Col>
            <Col md={6}><Form.Control value={profile.address || ""} placeholder="Address" onChange={e => setProfile({ ...profile, address: e.target.value })} /></Col>
            <Col md={2}><Button onClick={saveProfile}>Save</Button></Col>
          </Row>
        </Card.Body>
      </Card>

      <Card>
        <Card.Header>Available Sections</Card.Header>
        <Card.Body>
          <Table responsive striped bordered>
            <thead><tr><th>Course</th><th>Section</th><th>Instructor</th><th>Time</th><th>Room</th><th>Prerequisites</th><th></th></tr></thead>
            <tbody>
              {sections.map(section => (
                <tr key={section.id}>
                  <td>{section.code} - {section.name}</td>
                  <td>{section.section_number}</td>
                  <td>{section.instructor_name || "-"}</td>
                  <td>{section.days} {section.start_time}-{section.end_time}</td>
                  <td>{section.room}</td>
                  <td>{section.unmet_prerequisites.join(", ") || "-"}</td>
                  <td>
                    {section.is_registered
                      ? <Button variant="danger" size="sm" onClick={() => drop(section.id)}>Drop</Button>
                      : <Button size="sm" disabled={!section.can_register} onClick={() => enroll(section.id)}>Enroll</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    </>
  );
}

export default StudentAcademic;
