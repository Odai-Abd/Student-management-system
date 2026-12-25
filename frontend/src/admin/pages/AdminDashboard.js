import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaBuilding,
  FaBook,
  FaChartBar,
  FaUserGraduate,
  FaUserPlus,
  FaUsersCog,
  FaHome
} from 'react-icons/fa';
import ManageStudents from './ManageStudents';
import AdminProfile from './AdminProfile';
import ManageCourses from './ManageCourses';
import ManageGrades from './ManageGrades';
import AddStudentCourses from './Add-student-courses';
import AddAdmin from './AddAdmin';
import Cookies from 'js-cookie';
import api from '../../api';
import AcademicManagement from './AcademicManagement';
import AppShell from '../../components/AppShell';

function AdminDashboard() {
  const [activeComponent, setActiveComponent] = useState('profile');
  const navigate = useNavigate();

  console.log('[AdminDashboard]', {
    sessionType: 'HttpOnly cookie',
    requiredRole: 'admin',
    pathname: window.location.pathname
  });

  // وظيفة تسجيل الخروج
  const handleLogout = async () => {
    try {
      await api.post('/api/auth/logout');
  
      // بعد نجاح الطلب، تقدر تحذف الكوكي المحلي (لو موجود) وتعيد التوجيه
      Cookies.remove('student_id', { path: '/' });
      Cookies.remove('role', { path: '/' });
      navigate('/');
    } catch (error) {
      console.error('خطأ أثناء تسجيل الخروج:', error);
    }
  };
  

  // تحديد المكون النشط بناءً على الاختيار
  const renderComponent = () => {
    switch (activeComponent) {
      case 'profile':
        return <AdminProfile />;
      case 'students':
        return <ManageStudents />;
      case 'courses':
        return <ManageCourses />;
      case 'grades':
        return <ManageGrades />;
      case 'student-courses':
        return <AddStudentCourses />;
      case 'add-admin':
        return <AddAdmin />;
      case 'academic':
        return <AcademicManagement />;
      default:
        return <AdminProfile />;
    }
  };

  const navGroups = [
    {
      label: 'القائمة الرئيسية',
      items: [
        { key: 'profile', label: 'معلومات الأدمن', icon: FaHome },
        { key: 'students', label: 'إدارة الطلاب', icon: FaUserGraduate },
        { key: 'courses', label: 'إدارة المواد', icon: FaBook },
        { key: 'grades', label: 'إدارة العلامات', icon: FaChartBar }
      ]
    },
    {
      label: 'الإعدادات والهيكل',
      items: [
        { key: 'student-courses', label: 'إضافة مواد للطالب', icon: FaBuilding },
        { key: 'add-admin', label: 'إضافة مستخدم', icon: FaUserPlus },
        { key: 'academic', label: 'الأقسام والتخصصات والفصول والشعب', icon: FaUsersCog }
      ]
    }
  ];

  const pageMeta = {
    profile: ['معلومات الأدمن', 'إدارة بيانات حساب المسؤول'],
    students: ['إدارة الطلاب', 'بحث وإضافة وتعديل بيانات الطلاب'],
    courses: ['إدارة المواد', 'إدارة المواد الدراسية وبرامجها'],
    grades: ['إدارة العلامات', 'متابعة وتعديل درجات الطلاب'],
    'student-courses': ['تسجيل المواد', 'ربط الطلاب بموادهم الدراسية'],
    'add-admin': ['إضافة مستخدم', 'إنشاء حساب أدمن أو موظف قبول وتسجيل أو مدرس أو طالب'],
    academic: ['الهيكل الأكاديمي', 'الأقسام والتخصصات والفصول والشعب']
  };

  return (
    <AppShell
      title={pageMeta[activeComponent][0]}
      description={pageMeta[activeComponent][1]}
      roleLabel="مدير النظام"
      userName="مسؤول OD"
      navGroups={navGroups}
      activeKey={activeComponent}
      onNavigate={setActiveComponent}
      onLogout={handleLogout}
    >
      {renderComponent()}
    </AppShell>
  );
}

export default AdminDashboard;
