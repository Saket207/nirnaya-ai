import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, ROLES } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, canAccess } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  if (allowedRoles && !canAccess(allowedRoles)) {
    return <Navigate to={user?.role === ROLES.EMPLOYEE ? '/me' : '/dashboard'} replace />;
  }
  return children;
}
