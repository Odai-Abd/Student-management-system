import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaHome, FaBook, FaChartBar, FaCalendarAlt, FaClipboardCheck } from 'react-icons/fa';
import StudentProfile from './StudentProfile';  // صفحة عرض وتعديل معلومات الطالب
import ViewCourses from './ViewCourses';  // صفحة عرض المواد الدراسية
import ViewGrades from './ViewGrades';  // صفحة عرض العلامات
import Cookies from 'js-cookie';
import api from '../../api';
import StudentAcademic from './StudentAcademic';
import AppShell from '../../components/AppShell';
import StudentAttendance from './StudentAttendance';

function StudentDashboard() {
  const [activeComponent, setActiveComponent] = useState('profile');
  const navigate = useNavigate();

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
        return <StudentProfile />;
      case 'courses':
        return <ViewCourses />;
      case 'grades':
        return <ViewGrades />;
      case 'academic':
        return <StudentAcademic />;
      case 'attendance':
        return <StudentAttendance />;
      default:
        return <StudentProfile />;
    }
  };

  const navGroups = [
    {
      label: 'القائمة الرئيسية',
      items: [
        { key: 'profile', label: 'الملف الشخصي', icon: FaHome },
        { key: 'courses', label: 'جدول المواد للطالب', icon: FaBook },
        { key: 'grades', label: 'الدرجات والنتائج', icon: FaChartBar },
        { key: 'academic', label: 'GPA وCGPA', icon: FaCalendarAlt },
        { key: 'attendance', label: 'الحضور والغياب', icon: FaClipboardCheck }
      ]
    }
  ];

  const pageMeta = {
    profile: ['الملف الشخصي', 'عرض وتحديث بيانات الطالب'],
    courses: ['جدول المواد للطالب', 'أيام وأوقات الشُعب المسجّل بها الطالب'],
    grades: ['الدرجات والنتائج', 'نتائج المواد والمعدل'],
    academic: ['المعدل الأكاديمي', 'عرض GPA وCGPA'],
    attendance: ['الحضور والغياب', 'سجل الحضور ونسبة الالتزام']
  };

  return (
    <AppShell
      userRole="student"
      title={pageMeta[activeComponent][0]}
      description={pageMeta[activeComponent][1]}
      roleLabel="طالب"
      userName="حساب الطالب"
      navGroups={navGroups}
      activeKey={activeComponent}
      onNavigate={setActiveComponent}
      onLogout={handleLogout}
    >
      {renderComponent()}
    </AppShell>
  );
}

export default StudentDashboard;
