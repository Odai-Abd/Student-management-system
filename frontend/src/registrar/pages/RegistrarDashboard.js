import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import Cookies from "js-cookie";
import { FaUserGraduate, FaBook, FaCalendarAlt, FaExchangeAlt, FaUserCircle } from "react-icons/fa";
import api from "../../api";
import AppShell from "../../components/AppShell";
import AccountProfile from "../../components/AccountProfile";
import ManageStudents from "../../admin/pages/ManageStudents";
import ManageCourses from "../../admin/pages/ManageCourses";
import AcademicManagement from "../../admin/pages/AcademicManagement";
import RegistrarEnrollment from "./RegistrarEnrollment";

function RegistrarDashboard() {
  const [active, setActive] = useState("students");
  const navigate = useNavigate();

  const logout = async () => {
    await api.post("/api/auth/logout");
    Cookies.remove("student_id", { path: "/" });
    Cookies.remove("role", { path: "/" });
    navigate("/", { replace: true });
  };

  const pages = {
    students: ["إدارة الطلاب", "إضافة وتعديل بيانات الطلاب", <ManageStudents />],
    courses: ["إدارة المواد", "المواد والأقسام الأكاديمية", <ManageCourses />],
    terms: ["الفصول الدراسية", "تحديد وتفعيل الفصول", <AcademicManagement key={active} initialResource="terms" allowedResources={["terms"]} />],
    prerequisites: ["المتطلبات السابقة", "ربط المواد بمتطلباتها السابقة", <AcademicManagement key={active} initialResource="course_prerequisites" allowedResources={["course_prerequisites"]} />],
    sections: ["الشُعب", "إدارة شُعب المواد والفصول والمدرّسين", <AcademicManagement key={active} initialResource="sections" allowedResources={["sections"]} />],
    enrollment: ["التسجيل والسحب", "إدارة تسجيل الطلاب في الشُعب", <RegistrarEnrollment />],
    profile: ["الملف الشخصي", "عرض وتحديث بيانات حسابك", <AccountProfile />]
  };

  const [title, description, content] = pages[active];

  return (
    <AppShell
      userRole="registrar"
      title={title}
      description={description}
      roleLabel="مسؤول القبول والتسجيل"
      userName="حساب القبول والتسجيل"
      navGroups={[{
        label: "القائمة الرئيسية",
        items: [
          { key: "students", label: "إدارة الطلاب", icon: FaUserGraduate },
          { key: "courses", label: "إدارة المواد", icon: FaBook },
          { key: "terms", label: "الفصول الدراسية", icon: FaCalendarAlt },
          { key: "prerequisites", label: "المتطلبات السابقة", icon: FaBook },
          { key: "sections", label: "الشُعب", icon: FaCalendarAlt },
          { key: "enrollment", label: "التسجيل والسحب", icon: FaExchangeAlt },
          { key: "profile", label: "الملف الشخصي", icon: FaUserCircle }
        ]
      }]}
      activeKey={active}
      onNavigate={setActive}
      onLogout={logout}
    >
      {content}
    </AppShell>
  );
}

export default RegistrarDashboard;
