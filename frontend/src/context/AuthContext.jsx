import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/client';
import { clearAllFastCache } from '../utils/fastCache';

const AuthContext = createContext(null);

// Session limits:
// 1. Browser sessionStorage automatically clears when tab/browser is closed.
// 2. Idle inactivity timeout: 2 hours (handles Chrome "Continue where you left off" / laptop sleep).
// 3. Max session duration: 8 hours (1 work shift, matches Sanctum token expiration).
const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000;
const MAX_SESSION_MS = 8 * 60 * 60 * 1000;

const clearAuthStorage = () => {
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('user');
  sessionStorage.removeItem('session_last_active');
  sessionStorage.removeItem('session_login_at');
  clearAllFastCache();
  // Also purge any legacy persistent localStorage credentials
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};

const isSessionExpired = () => {
  const token = sessionStorage.getItem('token');
  if (!token) return false;

  const now = Date.now();
  const lastActive = Number(sessionStorage.getItem('session_last_active') || 0);
  const loginAt = Number(sessionStorage.getItem('session_login_at') || 0);

  if (!lastActive || !loginAt) return true;
  if (now - lastActive > IDLE_TIMEOUT_MS) return true;
  if (now - loginAt > MAX_SESSION_MS) return true;
  return false;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    // Always purge legacy localStorage auth so closing browser always logs out
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    if (isSessionExpired()) {
      clearAuthStorage();
      return null;
    }

    const saved = sessionStorage.getItem('user');
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => {
    if (isSessionExpired()) {
      clearAuthStorage();
      return null;
    }
    return sessionStorage.getItem('token');
  });
  const [loading, setLoading] = useState(() => Boolean(token && !user));

  const expireSession = useCallback(async () => {
    const hadToken = Boolean(sessionStorage.getItem('token'));
    if (hadToken) {
      try {
        await api.post('/logout');
      } catch {
        // Ignore network errors during auto-logout
      }
    }
    clearAuthStorage();
    setToken(null);
    setUser(null);

    const path = window.location.pathname;
    const isPublic = path === '/login' || path === '/' || path.startsWith('/guest');
    if (hadToken && !isPublic) {
      window.location.href = '/login?expired=1';
    }
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      const storedToken = sessionStorage.getItem('token');
      if (storedToken) {
        if (isSessionExpired()) {
          await expireSession();
          setLoading(false);
          return;
        }

        try {
          const res = await api.get('/me');
          setUser(res.data.user);
          sessionStorage.setItem('user', JSON.stringify(res.data.user));
          sessionStorage.setItem('session_last_active', String(Date.now()));
        } catch (err) {
          if (err.response?.status === 401 || !sessionStorage.getItem('user')) {
            clearAuthStorage();
            setUser(null);
            setToken(null);
          }
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, [expireSession]);

  // Activity tracker + periodic & visibility-based session expiration check
  useEffect(() => {
    if (!token) return;

    let lastWrite = Date.now();
    const recordActivity = () => {
      if (isSessionExpired()) {
        expireSession();
        return;
      }
      const now = Date.now();
      if (now - lastWrite > 15000) {
        sessionStorage.setItem('session_last_active', String(now));
        lastWrite = now;
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' && isSessionExpired()) {
        expireSession();
      }
    };

    const activityEvents = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    activityEvents.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    const intervalId = setInterval(() => {
      if (isSessionExpired()) {
        expireSession();
      }
    }, 60 * 1000);

    return () => {
      activityEvents.forEach((evt) => window.removeEventListener(evt, recordActivity));
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      clearInterval(intervalId);
    };
  }, [token, expireSession]);

  const login = async (email, password) => {
    const res = await api.post('/login', { email, password });
    const { token: newToken, user: newUser } = res.data;
    const nowStr = String(Date.now());

    clearAuthStorage();
    sessionStorage.setItem('token', newToken);
    sessionStorage.setItem('user', JSON.stringify(newUser));
    sessionStorage.setItem('session_login_at', nowStr);
    sessionStorage.setItem('session_last_active', nowStr);
    setToken(newToken);
    setUser(newUser);
    return newUser;
  };

  const logout = async () => {
    try {
      await api.post('/logout');
    } catch (e) {
      // ignore
    } finally {
      clearAuthStorage();
      setToken(null);
      setUser(null);
    }
  };

  const value = {
    user,
    token,
    loading,
    login,
    logout,
    isAdmin: user?.role === 'admin',
    isSecurity: user?.role === 'security',
    isPimpinan: user?.role === 'pimpinan',
    isTamu: user?.role === 'tamu',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
