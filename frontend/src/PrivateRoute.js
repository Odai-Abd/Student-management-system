import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import Cookies from 'js-cookie';
import api from './api';

const normalizeRole = (role) =>
  String(role || '').trim().toLowerCase();

const getDashboardPath = (role) => {
  const normalizedRole = normalizeRole(role);
  if (normalizedRole === 'admin') return '/admin-dashboard';
  if (normalizedRole === 'registrar') return '/registrar-dashboard';
  if (normalizedRole === 'instructor') return '/instructor-dashboard';
  if (normalizedRole === 'student') return '/student-dashboard';
  return null;
};

const PrivateRoute = ({ element: Element, requiredRole, ...rest }) => {
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null);
  const normalizedRequiredRole = normalizeRole(requiredRole);

  useEffect(() => {
    let active = true;

    api.get('/api/auth/me')
      .then((response) => {
        if (!active) return;
        const serverRole = normalizeRole(
          response.data?.user?.role ?? response.data?.role
        );
        if (serverRole) {
          setRole(serverRole);
          Cookies.set('role', serverRole, { expires: 7, path: '/' });
          const studentId =
            response.data?.user?.student_id || response.data?.student_id;
          if (studentId) {
            Cookies.set('student_id', studentId, { expires: 7, path: '/' });
          }
        } else {
          setRole(null);
        }
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        Cookies.remove('role', { path: '/' });
        Cookies.remove('student_id', { path: '/' });
        window.localStorage.removeItem('auth_token');
        setRole(null);
        console.log('[PrivateRoute] session rejected', {
          status: error.response?.status,
          timeout: error.code === 'ECONNABORTED',
          requiredRole: normalizedRequiredRole,
          pathname: window.location.pathname
        });
        setLoading(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [normalizedRequiredRole]);

  console.log('[PrivateRoute]', {
    loading,
    role,
    requiredRole: normalizedRequiredRole,
    pathname: window.location.pathname
  });

  if (loading) {
    return <div className="od-loading" role="status" aria-label="جارٍ التحقق من الجلسة"><div className="spinner-border text-primary" /></div>;
  }

  if (!role) {
    return <Navigate to="/" replace />;
  }

  if (normalizedRequiredRole && normalizedRequiredRole !== role) {
    const roleDashboard = getDashboardPath(role);
    return <Navigate to={roleDashboard || "/"} replace />;
  }
  return <Element {...rest} />;
};

export default PrivateRoute;
