import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Modal, Pagination, Spinner, Table } from 'react-bootstrap';
import { FaEdit, FaPlus, FaSave, FaSearch, FaTimes } from 'react-icons/fa';
import api from '../../api';

const roleConfig = {
  admin: { label: 'الأدمن', heading: 'إدارة الأدمن' },
  instructor: { label: 'المدرّسين', heading: 'إدارة المدرّسين' },
  registrar: { label: 'مسؤولي القبول والتسجيل', heading: 'إدارة القبول والتسجيل' }
};

const emptyForm = {
  full_name: '',
  email: '',
  phone: '',
  address: '',
  password: '',
  status: 'active',
  department_id: '',
  title: ''
};

function ManageRoleUsers({ role }) {
  const config = roleConfig[role];
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');

    api.get('/api/admin/users', {
      params: { page, role, status: 'all', search },
      signal: controller.signal
    })
      .then(({ data }) => {
        setUsers(Array.isArray(data.users) ? data.users : []);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        if (data.page !== page) setPage(data.page);
      })
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') {
          setError(requestError.response?.data?.message || 'تعذر تحميل الحسابات');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, role, search, refreshKey]);

  useEffect(() => {
    if (role !== 'instructor') return undefined;
    const controller = new AbortController();
    api.get('/api/admin/academic/lookup', {
      signal: controller.signal
    })
      .then(({ data }) => setDepartments(data.departments || []))
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') {
          setError(requestError.response?.data?.message || 'تعذر تحميل الأقسام');
        }
      });
    return () => controller.abort();
  }, [role]);

  const openAddModal = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setError('');
    setNotice('');
    setShowModal(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setForm({
      full_name: user.full_name || '',
      email: user.email || '',
      phone: user.phone || '',
      address: user.address || '',
      password: '',
      status: user.is_active && user.status === 'active' ? 'active' : 'inactive',
      department_id: user.department_id || '',
      title: user.title || ''
    });
    setError('');
    setNotice('');
    setShowModal(true);
  };

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      ...form,
      role,
      ...(role !== 'instructor' ? { department_id: undefined, title: undefined } : {})
    };
    if (editingUser && !payload.password) delete payload.password;

    const request = editingUser
      ? api.put(`/api/admin/users/${editingUser.id}`, payload)
      : api.post('/api/admin/add-admin', payload);

    request
      .then(({ data }) => {
        setNotice(data.message || (editingUser ? 'تم تحديث الحساب' : 'تم إنشاء الحساب'));
        setShowModal(false);
        setPage(1);
        if (!editingUser) setSearch('');
        setRefreshKey((current) => current + 1);
      })
      .catch((requestError) => {
        setError(requestError.response?.data?.message || 'تعذر حفظ بيانات الحساب');
      })
      .finally(() => setSaving(false));
  };

  const getStatus = (user) => {
    if (user.deleted_at) return 'مؤرشف';
    return user.is_active && user.status === 'active' ? 'نشط' : 'غير نشط';
  };

  if (!config) return <Alert variant="danger">قسم الإدارة المحدد غير معروف.</Alert>;

  return (
    <>
      <Card className="shadow-sm border-0">
        <Card.Header className="od-table-toolbar" dir="rtl">
          <h2 className="od-toolbar-title">{config.heading}</h2>
          <div className="od-toolbar-search">
            <FaSearch className="od-search-icon" />
            <Form.Control
              type="search"
              placeholder="ابحث بالاسم أو البريد أو الهاتف"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              aria-label={`البحث عن ${config.label}`}
            />
          </div>
          <Button className="od-primary-action od-toolbar-action" onClick={openAddModal}>
            <FaPlus /> إضافة {config.label}
          </Button>
        </Card.Header>

        <Card.Body className="p-0">
          {notice && <Alert variant="success" className="m-3">{notice}</Alert>}
          {error && !showModal && <Alert variant="danger" className="m-3">{error}</Alert>}
          {loading ? (
            <div className="text-center my-4" role="status" aria-label="جارٍ تحميل الحسابات">
              <Spinner animation="border" variant="primary" />
            </div>
          ) : !error && users.length === 0 ? (
            <p className="text-center text-muted my-4">لا توجد حسابات مطابقة للبحث</p>
          ) : !error ? (
            <>
              <div className="od-table-scroll">
                <Table responsive hover className="od-data-table" dir="rtl">
                  <thead>
                    <tr>
                      <th>الاسم الكامل</th>
                      <th>البريد الإلكتروني</th>
                      <th>رقم الهاتف</th>
                      {role === 'instructor' && <th>القسم / المسمى</th>}
                      <th>الحالة</th>
                      <th className="od-actions-column">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => {
                      const active = getStatus(user) === 'نشط';
                      return (
                        <tr key={user.id}>
                          <td><strong className="od-table-name">{user.full_name}</strong></td>
                          <td><span dir="ltr" className="od-mixed-value">{user.email}</span></td>
                          <td><span dir="ltr" className="od-mixed-value">{user.phone || '—'}</span></td>
                          {role === 'instructor' && (
                            <td>{[user.department_name, user.title].filter(Boolean).join(' — ') || '—'}</td>
                          )}
                          <td>
                            <span className={`od-status-badge ${active ? 'is-active' : 'is-inactive'}`}>
                              {getStatus(user)}
                            </span>
                          </td>
                          <td className="od-actions-column">
                            <Button className="od-edit-button" size="sm" onClick={() => openEditModal(user)}>
                              <FaEdit /> تعديل
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </div>
              <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap p-3" dir="rtl">
                <small className="text-muted">
                  عرض {Math.min((page - 1) * 20 + 1, total)}–{Math.min(page * 20, total)} من {total}
                </small>
                <Pagination className="mb-0" aria-label={`صفحات ${config.label}`}>
                  <Pagination.Prev
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    السابق
                  </Pagination.Prev>
                  <Pagination.Item active>{page} / {Math.max(totalPages, 1)}</Pagination.Item>
                  <Pagination.Next
                    disabled={page >= totalPages}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    التالي
                  </Pagination.Next>
                </Pagination>
              </div>
            </>
          ) : null}
        </Card.Body>
      </Card>

      <Modal show={showModal} onHide={() => setShowModal(false)} centered>
        <Form onSubmit={handleSubmit}>
          <Modal.Header closeButton>
            <Modal.Title>{editingUser ? `تعديل حساب ${config.label}` : `إضافة ${config.label}`}</Modal.Title>
          </Modal.Header>
          <Modal.Body dir="rtl">
            {error && <Alert variant="danger">{error}</Alert>}
            <Form.Group className="mb-3">
              <Form.Label>الاسم الكامل</Form.Label>
              <Form.Control name="full_name" value={form.full_name} onChange={updateForm} required minLength={3} />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>البريد الإلكتروني</Form.Label>
              <Form.Control name="email" type="email" value={form.email} onChange={updateForm} required dir="ltr" />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>رقم الهاتف (10 أرقام)</Form.Label>
              <Form.Control name="phone" type="tel" value={form.phone} onChange={updateForm} required pattern="[0-9]{10}" dir="ltr" />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>العنوان</Form.Label>
              <Form.Control name="address" value={form.address} onChange={updateForm} required minLength={3} />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>{editingUser ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور'}</Form.Label>
              <Form.Control
                name="password"
                type="password"
                value={form.password}
                onChange={updateForm}
                required={!editingUser}
                minLength={8}
                autoComplete="new-password"
              />
            </Form.Group>
            {role === 'instructor' && (
              <>
                <Form.Group className="mb-3">
                  <Form.Label>القسم</Form.Label>
                  <Form.Select name="department_id" value={form.department_id} onChange={updateForm} required>
                    <option value="">اختر القسم</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>{department.name}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
                <Form.Group className="mb-3">
                  <Form.Label>المسمى الوظيفي</Form.Label>
                  <Form.Control name="title" value={form.title} onChange={updateForm} />
                </Form.Group>
              </>
            )}
            {editingUser && (
              <Form.Group className="mb-3">
                <Form.Label>الحالة</Form.Label>
                <Form.Select name="status" value={form.status} onChange={updateForm}>
                  <option value="active">نشط</option>
                  <option value="inactive">غير نشط</option>
                </Form.Select>
              </Form.Group>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)} disabled={saving}>
              <FaTimes /> إلغاء
            </Button>
            <Button className="od-primary-action" type="submit" disabled={saving}>
              <FaSave /> {saving ? 'جارٍ الحفظ...' : 'حفظ'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </>
  );
}

export default ManageRoleUsers;
