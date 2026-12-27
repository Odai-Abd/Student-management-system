import React, { useState, useEffect } from "react";
import {
  Card,
  Button,
  Container,
  Row,
  Col,
  Form,
  Spinner,
  Modal,
  Table,
  Pagination,
} from "react-bootstrap";
import { FaEdit, FaPlus, FaSearch, FaTrash, FaSave, FaTimes, FaCheckCircle, FaExclamationCircle } from "react-icons/fa";
import api from "../../api";

function ManageStudents() {
  const [students, setStudents] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [majors, setMajors] = useState([]);

  const [newStudent, setNewStudent] = useState({
    full_name: "",
    email: "",
    phone: "",
    address: "",
    status: "نشط",
    password: "",
    major_id: "",
  });

  // رسائل الإضافة
  const [addMessage, setAddMessage] = useState("");
  const [addMessageType, setAddMessageType] = useState("");

  // رسائل التعديل
  const [updateMessage, setUpdateMessage] = useState("");
  const [updateMessageType, setUpdateMessageType] = useState("");

  useEffect(() => {
    fetchStudents();
    api
      .get("/api/admin/academic/lookup", { withCredentials: true })
      .then((response) => setMajors(response.data.majors || []))
      .catch((error) => console.error("Error fetching majors", error));
  }, []);

  const fetchStudents = () => {
    api
      .get("/api/admin/students")
      .then((response) => {
        setStudents(response.data);
        setLoading(false);
      })
      .catch((error) => {
        console.error("Error fetching students", error);
        setLoading(false);
      });
  };

  const handleEditClick = (student) => {
    setSelectedStudent({
      ...student,
      status: String(student.status || "").toLowerCase() === "active" || student.status === "نشط"
        ? "نشط"
        : "غير نشط"
    });
    setUpdateMessage("");
    setUpdateMessageType("");
    setShowModal(true);
  };

  const handleDelete = () => {
    if (!window.confirm('هل تريد أرشفة/تعطيل هذا الطالب؟ لن يتم حذف السجل نهائياً.')) return;
    api
      .delete(`/api/admin/student/${selectedStudent.id}`)
      .then((res) => {
        setUpdateMessage(res.data.message || "تمت أرشفة الطالب بنجاح");
        setUpdateMessageType("success");
        fetchStudents();
      })
      .catch((error) => {
        setUpdateMessage(
          error.response?.data?.message || "تعذر أرشفة الطالب"
        );
        setUpdateMessageType("error");
      });
  };

  const handleSaveChanges = () => {
    api
      .put(`/api/admin/student/${selectedStudent.id}`, {
        full_name: selectedStudent.full_name,
        email: selectedStudent.email,
        phone: selectedStudent.phone,
        address: selectedStudent.address,
        status: selectedStudent.status === "نشط" ? "active" : "inactive",
      })
      .then((res) => {
        setUpdateMessage(res.data.message || "تم التحديث بنجاح");
        setUpdateMessageType("success");
        fetchStudents();
      })
      .catch((error) => {
        const msg =
          error.response?.data?.message || "حدث خطأ أثناء التحديث";
        setUpdateMessage(msg);
        setUpdateMessageType("error");
      });
  };

  const handleAddStudent = () => {
    if (!newStudent.major_id) {
      setAddMessage("التخصص مطلوب لإضافة الطالب");
      setAddMessageType("error");
      return;
    }
    api
      .post("/api/admin/add-student", {
        full_name: newStudent.full_name,
        email: newStudent.email,
        phone: newStudent.phone,
        address: newStudent.address,
        status: newStudent.status === "نشط" ? "active" : "suspended",
        password: newStudent.password,
        major_id: newStudent.major_id,
      })
      .then((res) => {
        setAddMessage(res.data.message || "تمت الإضافة بنجاح");
        setAddMessageType("success");
        fetchStudents();
        setNewStudent({
          full_name: "",
          email: "",
          phone: "",
          address: "",
          status: "نشط",
          password: "",
          major_id: "",
        });
      })
      .catch((error) => {
        const msg =
          error.response?.data?.message || "حدث خطأ أثناء الإضافة";
        setAddMessage(msg);
        setAddMessageType("error");
      });
  };

  const filteredStudents = students.filter((student) =>
    [student.full_name, student.email, student.phone, student.address]
      .join(" ")
      .toLowerCase()
      .includes(searchTerm.toLowerCase())
  );
  const totalPages = Math.ceil(filteredStudents.length / 20);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const paginatedStudents = filteredStudents.slice((currentPage - 1) * 20, currentPage * 20);

  const isActive = (status) =>
    String(status || "").trim().toLowerCase() === "نشط" ||
    String(status || "").trim().toLowerCase() === "active";

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={10}>
          <Card className="shadow-sm border-0">
            <Card.Header className="od-table-toolbar">
              <h5 className="od-toolbar-title">إدارة الطلاب</h5>
              <div className="od-toolbar-search">
                <FaSearch className="od-search-icon" />
                <Form.Control
                  type="search"
                  placeholder="بحث عن طالب..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setPage(1);
                  }}
                  aria-label="بحث عن طالب"
                />
              </div>
              <Button className="od-primary-action od-toolbar-action" onClick={() => {
                setAddMessage("");
                setAddMessageType("");
                setShowAddModal(true);
              }}>
                <FaPlus /> إضافة طالب
              </Button>
            </Card.Header>
            <Card.Body className="p-0">
              {loading ? (
                <div className="text-center my-4">
                  <Spinner animation="border" variant="primary" />
                </div>
              ) : filteredStudents.length > 0 ? (
                <div className="od-table-scroll">
                  <Table responsive hover className="od-data-table" dir="rtl">
                    <thead>
                      <tr>
                        <th>الاسم الكامل</th>
                        <th>البريد الإلكتروني</th>
                        <th>رقم الهاتف</th>
                        <th>العنوان</th>
                        <th>الحالة</th>
                        <th className="od-actions-column">الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedStudents.map((student) => (
                        <tr key={student.id}>
                          <td><strong className="od-table-name">{student.full_name}</strong></td>
                          <td>
                            <span dir="ltr" className="od-mixed-value unicode-bidi-isolate">{student.email}</span>
                          </td>
                          <td>
                            <span dir="ltr" className="od-mixed-value unicode-bidi-isolate">{student.phone}</span>
                          </td>
                          <td><span className="od-address">{student.address}</span></td>
                          <td>
                            <span className={`od-status-badge ${isActive(student.status) ? "is-active" : "is-inactive"}`}>
                              {isActive(student.status) ? "نشط" : "غير نشط"}
                            </span>
                          </td>
                          <td className="od-actions-column">
                            <Button className="od-edit-button" size="sm" onClick={() => handleEditClick(student)}>
                              <FaEdit /> تعديل
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              ) : (
                <p className="text-center text-muted">لا يوجد طلاب متاحين</p>
              )}
              {!loading && filteredStudents.length > 0 && (
                <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap p-3" dir="rtl">
                  <small className="text-muted">
                    عرض {Math.min((currentPage - 1) * 20 + 1, filteredStudents.length)}–
                    {Math.min(currentPage * 20, filteredStudents.length)} من {filteredStudents.length} طالب
                  </small>
                  <Pagination className="mb-0" aria-label="صفحات الطلاب">
                    <Pagination.Prev
                      disabled={currentPage <= 1}
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                    >
                      السابق
                    </Pagination.Prev>
                    <Pagination.Item active>{currentPage} / {Math.max(totalPages, 1)}</Pagination.Item>
                    <Pagination.Next
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      التالي
                    </Pagination.Next>
                  </Pagination>
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* تعديل الطالب */}
      {selectedStudent && (
        <Modal show={showModal} onHide={() => setShowModal(false)} centered>
          <Modal.Header closeButton>
            <Modal.Title>تعديل بيانات الطالب</Modal.Title>
          </Modal.Header>
          {updateMessage && (
            <div className="d-flex justify-content-center my-3">
              <div
                className={`px-4 py-2 rounded  d-flex align-items-center gap-2 ${
                  updateMessageType === "error" ? "text-danger" : "text-success"
                }`}
                style={{
                  backgroundColor: "#fff",
                  fontWeight: "500",
                  fontSize: "16px",
                }}
              >
                {updateMessageType === "error"
                  ? <FaExclamationCircle />
                  : <FaCheckCircle />}
                <span>{updateMessage}</span>
              </div>
            </div>
          )}
          <Modal.Body>
            <Form>
              <Form.Group>
                <Form.Label>الاسم الكامل</Form.Label>
                <Form.Control
                  type="text"
                  value={selectedStudent.full_name}
                  onChange={(e) =>
                    setSelectedStudent({
                      ...selectedStudent,
                      full_name: e.target.value,
                    })
                  }
                />
              </Form.Group>

              <Form.Group>
                <Form.Label>البريد الإلكتروني</Form.Label>
                <Form.Control
                  type="email"
                  value={selectedStudent.email}
                  onChange={(e) =>
                    setSelectedStudent({
                      ...selectedStudent,
                      email: e.target.value,
                    })
                  }
                />
              </Form.Group>

              <Form.Group>
                <Form.Label>رقم الهاتف</Form.Label>
                <Form.Control
                  type="text"
                  value={selectedStudent.phone}
                  onChange={(e) =>
                    setSelectedStudent({
                      ...selectedStudent,
                      phone: e.target.value,
                    })
                  }
                />
              </Form.Group>

              <Form.Group>
                <Form.Label>العنوان</Form.Label>
                <Form.Control
                  type="text"
                  value={selectedStudent.address}
                  onChange={(e) =>
                    setSelectedStudent({
                      ...selectedStudent,
                      address: e.target.value,
                    })
                  }
                />
              </Form.Group>

              <Form.Group>
                <Form.Label>الحالة</Form.Label>
                <Form.Select
                  value={selectedStudent.status}
                  onChange={(e) =>
                    setSelectedStudent({
                      ...selectedStudent,
                      status: e.target.value,
                    })
                  }
                >
                  <option value="نشط">نشط</option>
                  <option value="غير نشط">غير نشط</option>
                </Form.Select>
              </Form.Group>
            </Form>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="danger" onClick={handleDelete}>
              <FaTrash /> أرشفة الطالب
            </Button>
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              <FaTimes /> رجوع
            </Button>
            <Button className="od-primary-action" onClick={handleSaveChanges}>
              <FaSave /> تأكيد
            </Button>
          </Modal.Footer>
        </Modal>
      )}

      {/* إضافة طالب */}
      {showAddModal && (
        <Modal show={showAddModal} onHide={() => setShowAddModal(false)} centered>
          <Modal.Header closeButton>
            <Modal.Title>إضافة طالب جديد</Modal.Title>
          </Modal.Header>
          {addMessage && (
            <div className="d-flex justify-content-center my-3">
              <div
                className={`px-4 py-2 rounded  d-flex align-items-center gap-2 ${
                  addMessageType === "error" ? "text-danger" : "text-success"
                }`}
                style={{
                  backgroundColor: "#fff",
                  fontWeight: "500",
                  fontSize: "16px",
                }}
              >
                {addMessageType === "error"
                  ? <FaExclamationCircle />
                  : <FaCheckCircle />}
                <span>{addMessage}</span>
              </div>
            </div>
          )}
          <Modal.Body>
            <Form>
              <Form.Group>
                <Form.Label>الاسم الكامل</Form.Label>
                <Form.Control
                  type="text"
                  value={newStudent.full_name}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, full_name: e.target.value })
                  }
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>البريد الإلكتروني</Form.Label>
                <Form.Control
                  type="email"
                  value={newStudent.email}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, email: e.target.value })
                  }
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>رقم الهاتف</Form.Label>
                <Form.Control
                  type="text"
                  value={newStudent.phone}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, phone: e.target.value })
                  }
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>العنوان</Form.Label>
                <Form.Control
                  type="text"
                  value={newStudent.address}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, address: e.target.value })
                  }
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>الحالة</Form.Label>
                <Form.Select
                  value={newStudent.status}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, status: e.target.value })
                  }
                >
                  <option value="نشط">نشط</option>
                  <option value="غير نشط">غير نشط</option>
                </Form.Select>
              </Form.Group>
              <Form.Group>
                <Form.Label>كلمة السر</Form.Label>
                <Form.Control
                  type="password"
                  value={newStudent.password}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, password: e.target.value })
                  }
                />
              </Form.Group>
              <Form.Group>
                <Form.Label>التخصص</Form.Label>
                <Form.Select
                  value={newStudent.major_id}
                  onChange={(e) =>
                    setNewStudent({ ...newStudent, major_id: e.target.value })
                  }
                  required
                >
                  <option value="">اختر التخصص</option>
                  {majors.map((major) => (
                    <option key={major.id} value={major.id}>
                      {major.name} ({major.total_credits_required || 0} ساعة)
                    </option>
                  ))}
                  {majors.length === 0 && (
                    <option value="" disabled>لا توجد تخصصات نشطة</option>
                  )}
                </Form.Select>
              </Form.Group>
            </Form>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowAddModal(false)}>
              <FaTimes /> رجوع
            </Button>
            <Button className="od-primary-action" onClick={handleAddStudent}>
              <FaPlus /> إضافة الطالب
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </Container>
  );
}

export default ManageStudents;
