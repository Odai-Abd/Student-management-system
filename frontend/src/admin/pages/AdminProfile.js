import React, { useState, useEffect } from "react";
import { Button } from "react-bootstrap";
import {
  FaUser,
  FaEnvelope,
  FaPhone,
  FaMapMarkerAlt,
  FaSave,
  FaEdit,
  FaArrowLeft,
  FaExclamationCircle,
  FaCheckCircle,
  FaUsers,
} from "react-icons/fa";
import api from "../../api";
import "./AdminProfile.css";

function AdminProfile() {
  const [userInfo, setUserInfo] = useState(null);
  const [updatedInfo, setUpdatedInfo] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadProfile = () => {
    setLoading(true);
    setLoadError("");
    api
      .get("/api/admin/profile")
      .then((response) => {
        setUserInfo(response.data);
        setUpdatedInfo(response.data);
        setLoadError("");
      })
      .catch((error) => {
        console.error("Error fetching profile data", error);
        setLoadError(
          error.response?.data?.message ||
          (error.code === "ECONNABORTED"
            ? "انتهت مهلة تحميل بيانات الحساب"
            : "تعذر تحميل بيانات الحساب")
        );
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setUpdatedInfo({
      ...updatedInfo,
      [name]: value,
    });
  };

  const handleSave = (e) => {
    if (e) e.preventDefault();
    api
      .put("/api/admin/profile", updatedInfo)
      .then((response) => {
        setUserInfo(updatedInfo);
        setIsEditing(false);
        setMessage(response.data.message || "تم تحديث البيانات بنجاح");
        setMessageType("success");
      })
      .catch((error) => {
        const errMsg =
          error.response?.data?.message || "حدث خطأ أثناء تحديث البيانات";
        setMessage(errMsg);
        setMessageType("error");
      });
  };

  const backToProfilePage = () => {
    setUpdatedInfo(userInfo);
    setIsEditing(false);
    setMessage("");
  };

  if (loading) {
    return (
      <div className="od-loading" role="status">
        <div className="spinner-border text-primary" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="od-profile-stage">
        <div
          className="od-data-state od-data-state-error"
          style={{ maxWidth: 740, width: "100%" }}
          role="alert"
        >
          <FaExclamationCircle />
          <span>{loadError}</span>
          <Button variant="outline-primary" onClick={loadProfile}>
            إعادة المحاولة
          </Button>
        </div>
      </div>
    );
  }

  if (!userInfo) {
    return (
      <div className="od-profile-stage">
        <div
          className="od-data-state"
          style={{ maxWidth: 740, width: "100%" }}
          role="status"
        >
          لا تتوفر بيانات الحساب.
        </div>
      </div>
    );
  }

  const infoRows = [
    {
      key: "full_name",
      label: "الاسم الكامل",
      value: userInfo.full_name || "—",
      icon: FaUser,
      isLtr: false,
    },
    {
      key: "email",
      label: "البريد الإلكتروني",
      value: userInfo.email || "—",
      icon: FaEnvelope,
      isLtr: true,
    },
    {
      key: "phone",
      label: "رقم الهاتف",
      value: userInfo.phone || "—",
      icon: FaPhone,
      isLtr: true,
    },
    {
      key: "address",
      label: "العنوان",
      value: userInfo.address || "—",
      icon: FaMapMarkerAlt,
      isLtr: false,
    },
  ];

  return (
    <div className="od-profile-stage">
      <section className="od-profile-card" aria-label="تفاصيل الحساب">
        <div className="od-profile-badge">
          <FaUsers aria-hidden="true" />
          <span>{isEditing ? "تعديل تفاصيل الحساب" : "تفاصيل الحساب"}</span>
        </div>

        {message && (
          <div
            className={`od-profile-alert ${messageType === "error" ? "is-error" : "is-success"
              }`}
            role="alert"
          >
            {messageType === "error" ? (
              <FaExclamationCircle aria-hidden="true" />
            ) : (
              <FaCheckCircle aria-hidden="true" />
            )}
            <span>{message}</span>
          </div>
        )}

        {isEditing ? (
          <form className="od-profile-form" onSubmit={handleSave}>
            <div className="od-profile-field">
              <label htmlFor="admin-full-name">الاسم الكامل</label>
              <input
                id="admin-full-name"
                type="text"
                name="full_name"
                value={updatedInfo.full_name || ""}
                onChange={handleChange}
              />
            </div>

            <div className="od-profile-field">
              <label htmlFor="admin-email">البريد الإلكتروني</label>
              <input
                id="admin-email"
                type="email"
                name="email"
                dir="ltr"
                value={updatedInfo.email || ""}
                onChange={handleChange}
              />
            </div>

            <div className="od-profile-field">
              <label htmlFor="admin-phone">رقم الهاتف</label>
              <input
                id="admin-phone"
                type="text"
                name="phone"
                dir="ltr"
                value={updatedInfo.phone || ""}
                onChange={handleChange}
              />
            </div>

            <div className="od-profile-field">
              <label htmlFor="admin-address">العنوان</label>
              <input
                id="admin-address"
                type="text"
                name="address"
                value={updatedInfo.address || ""}
                onChange={handleChange}
              />
            </div>

            <div className="od-profile-footer">
              <button type="submit" className="od-profile-btn-primary">
                <FaSave aria-hidden="true" />
                <span>تأكيد</span>
              </button>
              <button
                type="button"
                className="od-profile-btn-secondary"
                onClick={backToProfilePage}
              >
                <FaArrowLeft aria-hidden="true" />
                <span>رجوع</span>
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="od-profile-rows">
              {infoRows.map((row) => {
                const Icon = row.icon;
                return (
                  <div className="od-profile-row" key={row.key}>
                    <div className="od-profile-row-label">
                      <Icon className="od-profile-row-icon" aria-hidden="true" />
                      <span>{row.label}</span>
                    </div>
                    <div
                      className={`od-profile-row-value ${row.isLtr ? "is-ltr" : ""
                        }`}
                    >
                      {row.value}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="od-profile-footer">
              <button
                type="button"
                className="od-profile-btn-primary"
                onClick={() => {
                  setMessage("");
                  setIsEditing(true);
                }}
              >
                <FaEdit aria-hidden="true" />
                <span>تعديل الملف الشخصي</span>
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default AdminProfile;
