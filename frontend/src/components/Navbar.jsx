import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Clock, Menu } from 'lucide-react';

const Navbar = ({ onToggleSidebar }) => {
  const { user } = useAuth();
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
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
    <header style={{
      height: 64,
      background: '#ffffff',
      borderBottom: '1px solid var(--border-subtle)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 28px',
      position: 'sticky',
      top: 0,
      zIndex: 50,
      boxShadow: '0 1px 2px rgba(0,0,0,0.02)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <button
          type="button"
          onClick={onToggleSidebar}
          className="btn btn-secondary btn-sm mobile-menu-btn"
          title="Buka Menu Navigasi"
          style={{ padding: '6px 10px' }}
        >
          <Menu size={18} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8125rem', color: '#475569' }}>
          <Clock size={15} style={{ color: '#059669' }} />
          <span style={{ fontWeight: 600, color: '#0f172a' }}>{formattedTime}</span>
          <span style={{ color: '#cbd5e1' }}>•</span>
          <span>{formattedDate}</span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 10px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 'var(--radius-md)',
          fontSize: '0.75rem',
          color: '#334155',
          fontWeight: 500
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#059669' }}></span>
          <span>Terhubung</span>
        </div>

        <div style={{
          padding: '4px 10px',
          background: '#f0fdf4',
          border: '1px solid #bbf7d0',
          borderRadius: 'var(--radius-md)',
          fontSize: '0.75rem',
          fontWeight: 600,
          color: '#047857',
          textTransform: 'uppercase',
          letterSpacing: '0.03em'
        }}>
          {user?.role || 'Guest'}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
