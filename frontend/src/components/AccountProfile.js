import React, { useEffect, useState } from "react";
import { Alert, Button, Card, Form, Spinner } from "react-bootstrap";
import { FaEnvelope, FaMapMarkerAlt, FaPhone, FaUser } from "react-icons/fa";
import api from "../api";

const roleLabels = {
  admin: "مسؤول النظام",
  registrar: "مسؤول القبول والتسجيل",
  instructor: "مدرّس",
  student: "طالب"
};

function AccountProfile() {
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadProfile = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/api/auth/me/profile");
      setProfile(data);
      setDraft(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "تعذر تحميل بيانات الحساب");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.put("/api/auth/me/profile", {
        full_name: draft.full_name,
        email: draft.email,
        phone: draft.phone,
        address: draft.address
      });
      setProfile(data);
      setDraft(data);
      setEditing(false);
      setMessage("تم تحديث بيانات الحساب بنجاح");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "تعذر تحديث بيانات الحساب");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="od-loading" role="status"><Spinner animation="border" /></div>;
  }

  if (!profile) {
    return (
      <Alert variant="danger" role="alert">
        <div>{error || "لا تتوفر بيانات الحساب."}</div>
        <Button className="mt-2" variant="outline-danger" onClick={loadProfile}>
          إعادة المحاولة
        </Button>
      </Alert>
    );
  }

  const updateDraft = (event) => {
    const { name, value } = event.target;
    setDraft(current => ({ ...current, [name]: value }));
  };

  return (
    <Card className="shadow-sm border-0">
      <Card.Header className="d-flex justify-content-between align-items-center">
        <strong>الملف الشخصي</strong>
        {!editing && (
          <Button size="sm" variant="outline-primary" onClick={() => {
            setDraft(profile);
            setEditing(true);
            setMessage("");
          }}>
            تعديل البيانات
          </Button>
        )}
      </Card.Header>
      <Card.Body>
        {error && <Alert variant="danger" role="alert">{error}</Alert>}
        {message && <Alert variant="success" role="status">{message}</Alert>}
        {editing ? (
          <Form onSubmit={handleSave}>
            <Form.Group className="mb-3">
              <Form.Label htmlFor="account-profile-name">الاسم الكامل</Form.Label>
              <Form.Control id="account-profile-name" name="full_name" value={draft.full_name || ""} onChange={updateDraft} required minLength={3} />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label htmlFor="account-profile-email">البريد الإلكتروني</Form.Label>
              <Form.Control id="account-profile-email" type="email" name="email" dir="ltr" value={draft.email || ""} onChange={updateDraft} required />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label htmlFor="account-profile-phone">رقم الهاتف</Form.Label>
              <Form.Control id="account-profile-phone" name="phone" dir="ltr" value={draft.phone || ""} onChange={updateDraft} />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label htmlFor="account-profile-address">العنوان</Form.Label>
              <Form.Control id="account-profile-address" name="address" value={draft.address || ""} onChange={updateDraft} />
            </Form.Group>
            <div className="d-flex gap-2">
              <Button type="submit" disabled={saving}>
                {saving ? "جارٍ الحفظ..." : "حفظ التعديلات"}
              </Button>
              <Button variant="outline-secondary" disabled={saving} onClick={() => {
                setDraft(profile);
                setEditing(false);
                setError("");
              }}>
                إلغاء
              </Button>
            </div>
          </Form>
        ) : (
          <div className="d-grid gap-3">
            <div><FaUser className="ms-2 text-secondary" /><strong>الاسم الكامل:</strong> {profile.full_name || "—"}</div>
            <div><FaEnvelope className="ms-2 text-secondary" /><strong>البريد الإلكتروني:</strong> <span dir="ltr">{profile.email || "—"}</span></div>
            <div><FaPhone className="ms-2 text-secondary" /><strong>رقم الهاتف:</strong> <span dir="ltr">{profile.phone || "—"}</span></div>
            <div><FaMapMarkerAlt className="ms-2 text-secondary" /><strong>العنوان:</strong> {profile.address || "—"}</div>
            <div><strong>نوع الحساب:</strong> {roleLabels[profile.role] || profile.role}</div>
          </div>
        )}
      </Card.Body>
    </Card>
  );
}

export default AccountProfile;
