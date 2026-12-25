import React, { useState, useEffect } from 'react';
import { Card, Button, Container, Row, Col, Form, Spinner, Table } from 'react-bootstrap';
import { FaEdit, FaPlus, FaSearch, FaTrash, FaSave, FaTimes } from 'react-icons/fa';
import api from '../../api';

function ManageCourses() {
  const [courses, setCourses] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [editedCourse, setEditedCourse] = useState({});
  const [newCourse, setNewCourse] = useState({
    name: '',
    code: '',
    department_id: '',
    major_id: '',
    credits: ''
  });
  const [showAddForm, setShowAddForm] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [departments, setDepartments] = useState([]);
  const [majors, setMajors] = useState([]);

  useEffect(() => {
    fetchCourses();
    fetchCourseLookups();
  }, []);

  const fetchCourseLookups = () => {
    api
      .get('/api/admin/academic/lookup')
      .then((response) => {
        setDepartments(response.data.departments || []);
        setMajors(response.data.majors || []);
      })
      .catch((error) => {
        console.error('Error fetching course lookups', error);
        setActionMessage('تعذر تحميل الأقسام والتخصصات النشطة');
      });
  };

  const fetchCourses = () => {
    api
    .get('/api/admin/courses')
      .then((response) => {
        setCourses(response.data);
        setLoading(false);
      })
      .catch((error) => {
        console.error('Error fetching courses', error);
        setLoading(false);
      });
  };

  const handleEditClick = (course) => {
    setEditingCourseId(course.id);
    setEditedCourse({ ...course });
  };

  const handleSaveEdit = () => {
    api
  .put(`/api/admin/course/${editedCourse.id}`, editedCourse)
      .then(() => {
        fetchCourses();
        setEditingCourseId(null);
      })
      .catch((error) => console.error('Error updating course', error));
  };

  const handleDeleteCourse = (id) => {
    if (!window.confirm('هل تريد أرشفة/تعطيل هذه المادة؟ لن يتم حذفها نهائياً.')) return;
    setActionMessage('');
    api
    .delete(`/api/admin/course/${id}`)
      .then((response) => {
        setActionMessage(response.data.message);
        fetchCourses();
      })
      .catch((error) => {
        setActionMessage(
          error.response?.data?.message ||
          'تعذر أرشفة المادة'
        );
      });
  };

  const handleAddCourse = () => {
    setActionMessage('');
    api
      .post(
        '/api/admin/course',
        {
          name: newCourse.name,
          code: newCourse.code,
          department_id: newCourse.department_id,
          credits: Number(newCourse.credits),
        }
      )
      .then(() => {
        fetchCourses();
        setNewCourse({
          name: '',
          code: '',
          department_id: '',
          major_id: '',
          credits: ''
        });
        setShowAddForm(false);
      })
      .catch((error) => {
        setActionMessage(
          error.response?.data?.message ||
          'تعذر إضافة المادة'
        );
      });
  };

  const filteredMajors = majors.filter(
    (major) => major.department_id === newCourse.department_id
  );

  return (
    <Container className="mt-4">
      <Row className="justify-content-center">
        <Col md={10}>
          <Card className="shadow-lg border-0">
            {/* Header with improved layout */}
            <Card.Header className="od-table-toolbar">
              <h5 className="od-toolbar-title">إدارة المواد</h5>
              <div className="od-toolbar-search">
                <FaSearch className="od-search-icon" />
                <Form.Control
                  type="search"
                  placeholder="بحث عن مادة..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="بحث عن مادة"
                />
              </div>
              <Button className="od-primary-action od-toolbar-action" onClick={() => setShowAddForm(true)}>
                <FaPlus /> إضافة مادة
              </Button>
            </Card.Header>


            <Card.Body className="p-0">
              {actionMessage && (
                <div className="alert alert-warning mx-3 mt-3" role="alert">
                  {actionMessage}
                </div>
              )}
              {/* Add Course Form */}
              {showAddForm && (
                <Card className="mb-3 p-3 shadow-sm border-0 bg-light">
                  <Row className="align-items-center">
                    <Col md={2}>
                      <Form.Control
                        type="text"
                        placeholder="اسم المادة"
                        value={newCourse.name}
                        onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })}
                      />
                    </Col>
                    <Col md={2}>
                      <Form.Control
                        type="text"
                        placeholder="رمز المادة"
                        value={newCourse.code}
                        onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })}
                      />
                    </Col>
                    <Col md={2}>
                      <Form.Select
                        value={newCourse.department_id}
                        onChange={(e) => setNewCourse({
                          ...newCourse,
                          department_id: e.target.value,
                          major_id: ''
                        })}
                      >
                        <option value="">اختر القسم</option>
                        {departments.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                      </Form.Select>
                    </Col>
                    <Col md={2}>
                      <Form.Select
                        value={newCourse.major_id}
                        onChange={(e) => setNewCourse({ ...newCourse, major_id: e.target.value })}
                        disabled={!newCourse.department_id}
                      >
                        <option value="">اختر التخصص</option>
                        {filteredMajors.map((major) => (
                          <option key={major.id} value={major.id}>
                            {major.name} ({major.total_credits_required || 0} ساعة)
                          </option>
                        ))}
                      </Form.Select>
                    </Col>
                    <Col md={2}>
                      <Form.Control
                        type="number"
                        placeholder="الساعات"
                        value={newCourse.credits}
                        onChange={(e) => setNewCourse({ ...newCourse, credits: Number(e.target.value) })}
                      />
                    </Col>
                    <Col md={4} className="d-flex gap-2">
                      <Button className="od-primary-action" onClick={handleAddCourse}>
                        <FaSave /> حفظ
                      </Button>
                      <Button variant="secondary" onClick={() => setShowAddForm(false)}>
                        <FaTimes /> إلغاء
                      </Button>
                    </Col>
                  </Row>
                </Card>
              )}

              {/* Courses List */}
              {loading ? (
                <div className="text-center my-4">
                  <Spinner animation="border" variant="primary" />
                </div>
              ) : courses.length > 0 ? (
                <div className="od-table-scroll">
                  <Table responsive hover className="od-data-table" dir="rtl">
                    <thead>
                      <tr>
                        <th>اسم المادة</th>
                        <th>القسم</th>
                        <th>الساعات المعتمدة</th>
                        <th className="od-actions-column">الإجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courses
                        .filter((course) => course.name.toLowerCase().includes(searchTerm.toLowerCase()))
                        .map((course) => (
                          <tr key={course.id}>
                            {editingCourseId === course.id ? (
                              <>
                                <td>
                                  <Form.Control
                                    dir="ltr"
                                    className="od-course-name-input"
                                    value={editedCourse.name}
                                    onChange={(e) => setEditedCourse({ ...editedCourse, name: e.target.value })}
                                  />
                                </td>
                                <td>
                                  <Form.Select
                                    value={editedCourse.department_id || ''}
                                    onChange={(e) => setEditedCourse({
                                      ...editedCourse,
                                      department_id: e.target.value,
                                      department: ''
                                    })}
                                  >
                                    <option value="">اختر القسم</option>
                                    {departments.map((department) => (
                                      <option key={department.id} value={department.id}>
                                        {department.name}
                                      </option>
                                    ))}
                                  </Form.Select>
                                </td>
                                <td>
                                  <Form.Control
                                    type="number"
                                    min="0"
                                    value={editedCourse.credits}
                                    onChange={(e) => setEditedCourse({ ...editedCourse, credits: Number(e.target.value) })}
                                  />
                                </td>
                                <td className="od-actions-column">
                                  <div className="od-row-actions">
                                    <Button className="od-primary-action" size="sm" onClick={handleSaveEdit}>
                                      <FaSave /> حفظ
                                    </Button>
                                    <Button variant="secondary" size="sm" onClick={() => setEditingCourseId(null)}>
                                      <FaTimes /> إلغاء
                                    </Button>
                                    <Button className="od-delete-button" size="sm" onClick={() => handleDeleteCourse(course.id)}>
                                      <FaTrash /> أرشفة
                                    </Button>
                                  </div>
                                </td>
                              </>
                            ) : (
                              <>
                                <td>
                                  <strong className="od-course-name" dir="ltr">{course.name}</strong>
                                </td>
                                <td><span className="od-table-text">{course.department}</span></td>
                                <td><span className="od-credit-count">{course.credits} ساعات</span></td>
                                <td className="od-actions-column">
                                  <div className="od-row-actions">
                                    <Button className="od-edit-button" size="sm" onClick={() => handleEditClick(course)}>
                                      <FaEdit /> تعديل
                                    </Button>
                                  </div>
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                    </tbody>
                  </Table>
                </div>
              ) : (
                <p className="text-center text-muted">لا يوجد مواد متاحة</p>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default ManageCourses;
