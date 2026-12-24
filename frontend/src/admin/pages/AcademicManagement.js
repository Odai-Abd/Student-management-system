import React, { useCallback, useEffect, useState } from "react";
import { Card, Container, Form, Button, Table, Row, Col } from "react-bootstrap";
import api from "../../api";

const emptyDepartment = { name: "", code: "" };
const emptyMajor = { department_id: "", name: "", code: "", total_credits_required: "" };
const emptyTerm = { name: "", start_date: "", end_date: "", is_active: false };
const emptySection = { course_id: "", term_id: "", instructor_id: "", section_number: "", days: "", start_time: "", end_time: "", room: "", capacity: "" };
const emptyPrerequisite = { course_id: "", prerequisite_course_id: "" };

function AcademicManagement() {
  const [active, setActive] = useState("departments");
  const [lookup, setLookup] = useState({ departments: [], majors: [], terms: [], courses: [], instructors: [] });
  const [rows, setRows] = useState([]);
  const [department, setDepartment] = useState(emptyDepartment);
  const [major, setMajor] = useState(emptyMajor);
  const [term, setTerm] = useState(emptyTerm);
  const [section, setSection] = useState(emptySection);
  const [prerequisite, setPrerequisite] = useState(emptyPrerequisite);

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
    const payload =
      active === "departments" ? department :
      active === "majors" ? major :
      active === "terms" ? term :
      active === "sections" ? section :
      prerequisite;
    await api.post(`/api/admin/academic/${active}`, payload);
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
    await api.delete(`/api/admin/academic/${active}/${id}`);
    await loadRows(active);
  };

  return (
    <Container fluid>
      <Card className="shadow-sm">
        <Card.Header className="d-flex gap-2 flex-wrap">
          {["departments", "majors", "terms", "sections", "course_prerequisites"].map((resource) => (
            <Button key={resource} size="sm" variant={active === resource ? "primary" : "outline-primary"} onClick={() => setActive(resource)}>
              {resource.replace("_", " ")}
            </Button>
          ))}
        </Card.Header>
        <Card.Body>
          <Form onSubmit={submit}>
            {active === "departments" && (
              <Row>
                <Col><Form.Control placeholder="Name" value={department.name} onChange={e => setDepartment({ ...department, name: e.target.value })} /></Col>
                <Col><Form.Control placeholder="Code" value={department.code} onChange={e => setDepartment({ ...department, code: e.target.value })} /></Col>
              </Row>
            )}
            {active === "majors" && (
              <Row className="g-2">
                <Col><Form.Select value={major.department_id} onChange={e => setMajor({ ...major, department_id: e.target.value })}><option value="">Department</option>{lookup.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</Form.Select></Col>
                <Col><Form.Control placeholder="Name" value={major.name} onChange={e => setMajor({ ...major, name: e.target.value })} /></Col>
                <Col><Form.Control placeholder="Code" value={major.code} onChange={e => setMajor({ ...major, code: e.target.value })} /></Col>
                <Col><Form.Control type="number" placeholder="Credits" value={major.total_credits_required} onChange={e => setMajor({ ...major, total_credits_required: e.target.value })} /></Col>
              </Row>
            )}
            {active === "terms" && (
              <Row className="g-2">
                <Col><Form.Control placeholder="Name" value={term.name} onChange={e => setTerm({ ...term, name: e.target.value })} /></Col>
                <Col><Form.Control type="date" value={term.start_date} onChange={e => setTerm({ ...term, start_date: e.target.value })} /></Col>
                <Col><Form.Control type="date" value={term.end_date} onChange={e => setTerm({ ...term, end_date: e.target.value })} /></Col>
                <Col><Form.Check label="Active" checked={term.is_active} onChange={e => setTerm({ ...term, is_active: e.target.checked })} /></Col>
              </Row>
            )}
            {active === "sections" && (
              <Row className="g-2">
                <Col><Form.Select value={section.course_id} onChange={e => setSection({ ...section, course_id: e.target.value })}><option value="">Course</option>{lookup.courses.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}</Form.Select></Col>
                <Col><Form.Select value={section.term_id} onChange={e => setSection({ ...section, term_id: e.target.value })}><option value="">Term</option>{lookup.terms.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Form.Select></Col>
                <Col><Form.Select value={section.instructor_id} onChange={e => setSection({ ...section, instructor_id: e.target.value })}><option value="">Instructor</option>{lookup.instructors.map(i => <option key={i.id} value={i.id}>{i.full_name}</option>)}</Form.Select></Col>
                <Col><Form.Control placeholder="Section" value={section.section_number} onChange={e => setSection({ ...section, section_number: e.target.value })} /></Col>
                <Col><Form.Control placeholder="Days" value={section.days} onChange={e => setSection({ ...section, days: e.target.value })} /></Col>
                <Col><Form.Control type="time" value={section.start_time} onChange={e => setSection({ ...section, start_time: e.target.value })} /></Col>
                <Col><Form.Control type="time" value={section.end_time} onChange={e => setSection({ ...section, end_time: e.target.value })} /></Col>
                <Col><Form.Control placeholder="Room" value={section.room} onChange={e => setSection({ ...section, room: e.target.value })} /></Col>
                <Col><Form.Control type="number" placeholder="Capacity" value={section.capacity} onChange={e => setSection({ ...section, capacity: e.target.value })} /></Col>
              </Row>
            )}
            {active === "course_prerequisites" && (
              <Row>
                <Col><Form.Select value={prerequisite.course_id} onChange={e => setPrerequisite({ ...prerequisite, course_id: e.target.value })}><option value="">Course</option>{lookup.courses.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}</Form.Select></Col>
                <Col><Form.Select value={prerequisite.prerequisite_course_id} onChange={e => setPrerequisite({ ...prerequisite, prerequisite_course_id: e.target.value })}><option value="">Prerequisite</option>{lookup.courses.map(c => <option key={c.id} value={c.id}>{c.code}</option>)}</Form.Select></Col>
              </Row>
            )}
            <Button type="submit" className="mt-3" size="sm">Add</Button>
          </Form>

          <Table responsive striped bordered className="mt-3">
            <thead><tr>{rows[0] && Object.keys(rows[0]).map(key => <th key={key}>{key}</th>)}<th></th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.id || `${row.course_id}-${row.prerequisite_course_id}`}>{Object.values(row).map((value, index) => <td key={index}>{String(value ?? "")}</td>)}<td><Button size="sm" variant="danger" onClick={() => remove(row)}>Delete</Button></td></tr>)}</tbody>
          </Table>
        </Card.Body>
      </Card>
    </Container>
  );
}

export default AcademicManagement;
