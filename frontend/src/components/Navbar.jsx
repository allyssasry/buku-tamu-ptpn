import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Clock, Menu } from 'lucide-react';

const Navbar = ({ onToggleSidebar }) => {
  const { user } = useAuth();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isConnected, setIsConnected] = useState(() => navigator.onLine);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);

    const handleOnline = () => setIsConnected(true);
    const handleOffline = () => setIsConnected(false);
    const handleApiStatus = (e) => setIsConnected(Boolean(e.detail));

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('api:status', handleApiStatus);

    return () => {
      clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('api:status', handleApiStatus);
    };
  }, []);

  const formattedTime = currentTime.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const formattedDate = currentTime.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  return (
    <header className="app-navbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <button
          type="button"
          onClick={onToggleSidebar}
          className="btn btn-secondary btn-sm mobile-menu-btn"
          title="Buka Menu Navigasi"
          style={{ padding: '6px 10px', flexShrink: 0 }}
        >
          <Menu size={18} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8125rem', color: '#475569', minWidth: 0 }}>
          <Clock size={15} style={{ color: '#059669', flexShrink: 0 }} />
          <span style={{ fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap' }}>{formattedTime}</span>
          <span className="navbar-date-sep" style={{ color: '#cbd5e1' }}>•</span>
          <span className="navbar-date" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {formattedDate}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        <div
          className="navbar-role-badge"
          title={isConnected ? 'Server & API terhubung' : 'Koneksi ke server terputus'}
          style={{
            background: isConnected ? '#f0fdf4' : '#fef2f2',
            border: `1px solid ${isConnected ? '#bbf7d0' : '#fecaca'}`,
            color: isConnected ? '#047857' : '#b91c1c',
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: isConnected ? '#16a34a' : '#dc2626',
              flexShrink: 0,
            }}
          />
          <span>{user?.role || 'Guest'}</span>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
