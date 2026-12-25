import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setToken, onSignedOut, tokenExpiry } from '../api/api';

const AuthContext = createContext(null);

export const ROLES = { EMPLOYEE: 'employee', HR_STAFF: 'hr_staff', HR_ADMIN: 'hr_admin' };
export const ROLE_LABELS = { employee: 'Employee', hr_staff: 'HR staff', hr_admin: 'HR admin' };

const STORAGE_KEY = 'nirnaya_session';

// Kept in localStorage so every tab (like the one-page report) shares one sign-in.
// The token itself expires after 12 hours.
function readSaved() {
  try {
    sessionStorage.removeItem(STORAGE_KEY); // older versions kept it here
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved?.token && saved?.user && tokenExpiry(saved.token) * 1000 > Date.now()) {
      setToken(saved.token);
      return saved.user;
    }
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* a broken saved session just means signing in again */
  }
  return null;
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readSaved);
  const [notice, setNotice] = useState('');

  const logout = useCallback(() => {
    setToken(null);
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }, []);

  useEffect(() => onSignedOut(() => {
    logout();
    setNotice('Your session ended. Please sign in again.');
  }), [logout]);

  // Signing in or out in one tab updates the others.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY) return;
      const next = readSaved();
      if (!next) setToken(null);
      setUser(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await api.login(email, password);
    setToken(token);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user: u }));
    setNotice('');
    setUser(u);
    return u;
  }, []);

  const value = useMemo(() => ({
    user,
    notice,
    isAuthenticated: Boolean(user),
    role: user?.role,
    isHR: user?.role === ROLES.HR_STAFF || user?.role === ROLES.HR_ADMIN,
    isAdmin: user?.role === ROLES.HR_ADMIN,
    login,
    logout,
    canAccess: (roles) => Boolean(user) && (!roles?.length || roles.includes(user.role)),
  }), [user, notice, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
