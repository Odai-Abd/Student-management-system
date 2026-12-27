import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaBuilding,
  FaBook,
  FaChartBar,
  FaUserGraduate,
  FaUsersCog,
  FaHome,
  FaUserShield,
  FaChalkboardTeacher,
  FaUserCog
} from 'react-icons/fa';
import ManageStudents from './ManageStudents';
import AdminProfile from './AdminProfile';
import ManageCourses from './ManageCourses';
import ManageGrades from './ManageGrades';
import AddStudentCourses from './Add-student-courses';
import Cookies from 'js-cookie';
import api from '../../api';
import AcademicManagement from './AcademicManagement';
import ManageRoleUsers from './ManageRoleUsers';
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
      case 'admins':
        return <ManageRoleUsers role="admin" />;
      case 'instructors':
        return <ManageRoleUsers role="instructor" />;
      case 'registrars':
        return <ManageRoleUsers role="registrar" />;
      case 'courses':
        return <ManageCourses />;
      case 'grades':
        return <ManageGrades />;
      case 'student-courses':
        return <AddStudentCourses />;
      case 'academic-departments':
        return <AcademicManagement key={activeComponent} initialResource="departments" allowedResources={['departments']} />;
      case 'academic-majors':
        return <AcademicManagement key={activeComponent} initialResource="majors" allowedResources={['majors']} />;
      case 'academic-sections':
        return <AcademicManagement key={activeComponent} initialResource="sections" allowedResources={['sections']} />;
      case 'academic-terms':
        return <AcademicManagement key={activeComponent} initialResource="terms" allowedResources={['terms']} />;
      case 'academic-prerequisites':
        return <AcademicManagement key={activeComponent} initialResource="course_prerequisites" allowedResources={['course_prerequisites']} />;
      default:
        return <AdminProfile />;
    }
  };

  const navGroups = [
    {
      label: 'الصفحة الرئيسية',
      items: [
        { key: 'profile', label: 'معلومات الأدمن', icon: FaHome }
      ]
    },
    {
      label: 'إدارة الحسابات',
      items: [
        {
          key: 'user-management',
          label: 'إدارة المستخدمين',
          icon: FaUsersCog,
          children: [
            { key: 'admins', label: 'إدارة الأدمن', icon: FaUserShield },
            { key: 'instructors', label: 'إدارة المدرّسين', icon: FaChalkboardTeacher },
            { key: 'students', label: 'إدارة الطلاب', icon: FaUserGraduate },
            { key: 'registrars', label: 'إدارة القبول والتسجيل', icon: FaUserCog }
          ]
        }
      ]
    },
    {
      label: 'الهيكل الأكاديمي',
      items: [
        {
          key: 'academic-management',
          label: 'الأقسام والتخصصات والفصول والشُعب',
          icon: FaBuilding,
          children: [
            { key: 'academic-departments', label: 'الأقسام' },
            { key: 'academic-majors', label: 'التخصصات' },
            { key: 'academic-sections', label: 'الشُعب' },
            { key: 'academic-terms', label: 'الفصول الدراسية' },
            { key: 'academic-prerequisites', label: 'المتطلبات السابقة' }
          ]
        },
        { key: 'student-courses', label: 'إضافة مواد للطالب', icon: FaBook }
      ]
    },
    {
      label: 'إدارة المواد والنتائج',
      items: [
        { key: 'courses', label: 'إدارة المواد', icon: FaBook },
        { key: 'grades', label: 'إدارة العلامات', icon: FaChartBar }
      ]
    }
  ];

  const pageMeta = {
    profile: ['معلومات الأدمن', 'إدارة بيانات حساب المسؤول'],
    admins: ['إدارة الأدمن', 'إضافة حسابات الأدمن والبحث عنها وتعديلها'],
    instructors: ['إدارة المدرّسين', 'إضافة حسابات المدرّسين والبحث عنها وتعديلها'],
    students: ['إدارة الطلاب', 'بحث وإضافة وتعديل بيانات الطلاب'],
    registrars: ['إدارة القبول والتسجيل', 'إضافة حسابات موظفي القبول والتسجيل والبحث عنها وتعديلها'],
    courses: ['إدارة المواد', 'إدارة المواد الدراسية وبرامجها'],
    grades: ['إدارة العلامات', 'متابعة وتعديل درجات الطلاب'],
    'student-courses': ['تسجيل المواد', 'ربط الطلاب بموادهم الدراسية'],
    'academic-departments': ['إدارة الأقسام', 'إضافة الأقسام الأكاديمية ومراجعتها'],
    'academic-majors': ['إدارة التخصصات', 'إضافة التخصصات وربطها بالأقسام'],
    'academic-sections': ['إدارة الشُعب', 'إضافة الشُعب ومراجعة مواعيدها'],
    'academic-terms': ['إدارة الفصول الدراسية', 'إضافة الفصول الدراسية ومراجعة تواريخها'],
    'academic-prerequisites': ['إدارة المتطلبات السابقة', 'ربط المواد بمتطلباتها السابقة']
  };

  return (
    <AppShell
      userRole="admin"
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
