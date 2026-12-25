import React, { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import api from '../../api';

const ProtectedRoute = () => {
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState(null);

  useEffect(() => {
    api.get('/api/auth/me')
      .then((response) => {
        setRole(String(response.data?.role || '').trim().toLowerCase());
      })
      .catch(() => setRole(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="od-loading" role="status" aria-label="جارٍ التحقق من الجلسة"><div className="spinner-border text-primary" /></div>;
  return role === 'admin'
    ? <Outlet />
    : <Navigate to="/" replace />;
};

export default ProtectedRoute;
