import React from 'react';
import { Outlet } from 'react-router-dom';
import PrivateRoute from '../../PrivateRoute';

const ProtectedRoute = () => {
  return <PrivateRoute element={Outlet} requiredRole="admin" />;
};

export default ProtectedRoute;
