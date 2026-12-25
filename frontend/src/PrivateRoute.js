import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api from './api';

const normalizeRole = (role) =>
  String(role || '').trim().toLowerCase();

const getDashboardPath = (role) => {
  const normalizedRole = normalizeRole(role);
  if (normalizedRole === 'admin') return '/admin-dashboard';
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
        setRole(normalizeRole(response.data?.role));
      })
      .catch((error) => {
        if (!active) return;
        setRole(null);
        console.log('[PrivateRoute] session rejected', {
          status: error.response?.status,
          requiredRole: normalizedRequiredRole,
          pathname: window.location.pathname
        });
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
