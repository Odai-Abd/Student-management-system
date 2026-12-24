import React from 'react';
import { Navigate } from 'react-router-dom';

import Cookies from 'js-cookie';

const PrivateRoute = ({ element: Element, requiredRole, ...rest }) => {

  const token = Cookies.get('jwt_token'); // استرجاع التوكن من الكوكيز
  const role = String(Cookies.get('role') || '').trim().toLowerCase();
  const normalizedRequiredRole = String(requiredRole || '').trim().toLowerCase();

  if (!token) {
    return <Navigate to="/" replace />;
  }

  if (normalizedRequiredRole && normalizedRequiredRole !== role) {
    if (role === "admin") {
      return <Navigate to="/admin-dashboard" replace />;
    } else if (role === "student") {
      return <Navigate to="/student-dashboard" replace />;
    } else if (role === "instructor") {
      return <Navigate to="/instructor-dashboard" replace />;
    }
    return <Navigate to="/" replace />;
  }
  // إذا كان التوكن موجودًا والدور صحيح، يعرض المكون المحدد
  return <Element {...rest} />;
};

export default PrivateRoute;
