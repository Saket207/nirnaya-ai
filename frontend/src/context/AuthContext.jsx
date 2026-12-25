import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setToken, onSignedOut } from '../api/api';

const AuthContext = createContext(null);

export const ROLES = { EMPLOYEE: 'employee', HR_STAFF: 'hr_staff', HR_ADMIN: 'hr_admin' };
export const ROLE_LABELS = { employee: 'Employee', hr_staff: 'HR staff', hr_admin: 'HR admin' };

const STORAGE_KEY = 'nirnaya_session';

function readSaved() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (saved?.token && saved?.user) {
      setToken(saved.token);
      return saved.user;
    }
  } catch {
    /* a broken saved session just means signing in again */
  }
  return null;
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readSaved);

  const logout = useCallback(() => {
    setToken(null);
    sessionStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }, []);

  useEffect(() => onSignedOut(logout), [logout]);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await api.login(email, password);
    setToken(token);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user: u }));
    setUser(u);
    return u;
  }, []);

  const value = useMemo(() => ({
    user,
    isAuthenticated: Boolean(user),
    role: user?.role,
    isHR: user?.role === ROLES.HR_STAFF || user?.role === ROLES.HR_ADMIN,
    isAdmin: user?.role === ROLES.HR_ADMIN,
    login,
    logout,
    canAccess: (roles) => Boolean(user) && (!roles?.length || roles.includes(user.role)),
  }), [user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
