
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'https://buku-tamu-backend-opal.vercel.app/api',
  timeout: 30000,
  headers: {
    'Accept': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    window.dispatchEvent(new CustomEvent('api:status', { detail: true }));
    return response;
  },
  (error) => {
    if (!error.response) {
      window.dispatchEvent(new CustomEvent('api:status', { detail: false }));
    } else {
      window.dispatchEvent(new CustomEvent('api:status', { detail: true }));
    }

    if (error.response && error.response.status === 401) {
      const appMode = import.meta.env.VITE_APP_MODE || 'all';
      const isPublicPath =
        appMode === 'guest' ||
        window.location.pathname === '/login' ||
        (appMode !== 'portal' && window.location.pathname === '/') ||
        window.location.pathname.startsWith('/guest');

      if (!isPublicPath) {
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('session_last_active');
        sessionStorage.removeItem('session_login_at');
        localStorage.removeItem('token');
        localStorage.removeItem('user');

        if (window.location.pathname !== '/login') {
          window.location.href = '/login?expired=1';
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;
