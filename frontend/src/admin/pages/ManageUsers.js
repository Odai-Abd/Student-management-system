import React, { useEffect, useState } from 'react';
import { Alert, Card, Form, Pagination, Spinner, Table } from 'react-bootstrap';
import { FaSearch } from 'react-icons/fa';
import api from '../../api';

const roleLabels = {
  admin: 'أدمن',
  registrar: 'قبول وتسجيل',
  instructor: 'مدرّس',
  student: 'طالب'
};

function ManageUsers() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');

    api.get('/api/admin/users', {
      params: { page, role, status, search },
      signal: controller.signal
    })
      .then(({ data }) => {
        setUsers(data.users);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        setPage(data.page);
      })
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') {
          setError(requestError.response?.data?.message || 'تعذر تحميل المستخدمين');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, role, status, search]);

  const updateFilter = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const getStatus = (user) => {
    if (user.deleted_at) return 'مؤرشف';
    return user.is_active && user.status === 'active' ? 'نشط' : 'غير نشط';
  };

  return (
    <Card className="shadow-sm border-0">
      <Card.Header className="od-table-toolbar" dir="rtl">
        <h2 className="od-toolbar-title">إدارة المستخدمين</h2>
        <div className="od-toolbar-search">
          <FaSearch className="od-search-icon" />
          <Form.Control
            type="search"
            placeholder="ابحث بالاسم أو البريد أو الهاتف"
            value={search}
            onChange={updateFilter(setSearch)}
            aria-label="البحث عن مستخدم"
          />
        </div>
        <Form.Select
          value={role}
          onChange={updateFilter(setRole)}
          aria-label="تصفية حسب الدور"
          style={{ maxWidth: 180 }}
        >
          <option value="all">كل الأدوار</option>
          <option value="admin">أدمن</option>
          <option value="registrar">قبول وتسجيل</option>
          <option value="instructor">مدرّس</option>
          <option value="student">طالب</option>
        </Form.Select>
        <Form.Select
          value={status}
          onChange={updateFilter(setStatus)}
          aria-label="تصفية حسب الحالة"
          style={{ maxWidth: 160 }}
        >
          <option value="all">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="inactive">غير نشط</option>
          <option value="archived">مؤرشف</option>
        </Form.Select>
      </Card.Header>

      <Card.Body className="p-0">
        {error && <Alert variant="danger" className="m-3">{error}</Alert>}
        {loading ? (
          <div className="text-center my-4" role="status" aria-label="جارٍ تحميل المستخدمين">
            <Spinner animation="border" variant="primary" />
          </div>
        ) : !error && users.length === 0 ? (
          <p className="text-center text-muted my-4">لا يوجد مستخدمون مطابقون للفلاتر</p>
        ) : !error ? (
          <>
            <div className="od-table-scroll">
              <Table responsive hover className="od-data-table" dir="rtl">
                <thead>
                  <tr>
                    <th>الاسم الكامل</th>
                    <th>البريد الإلكتروني</th>
                    <th>رقم الهاتف</th>
                    <th>الدور</th>
                    <th>الحالة</th>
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
                        <td>{roleLabels[user.role] || user.role}</td>
                        <td>
                          <span className={`od-status-badge ${active ? 'is-active' : 'is-inactive'}`}>
                            {getStatus(user)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
            <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap p-3" dir="rtl">
              <small className="text-muted">
                عرض {Math.min((page - 1) * 20 + 1, total)}–{Math.min(page * 20, total)} من {total} مستخدم
              </small>
              <Pagination className="mb-0" aria-label="صفحات المستخدمين">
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
  );
}

export default ManageUsers;
