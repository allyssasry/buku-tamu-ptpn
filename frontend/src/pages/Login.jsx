import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Shield, Lock, Mail, AlertCircle, ArrowRight, QrCode } from 'lucide-react';

const Login = () => {
  const [searchParams] = useSearchParams();
  const isExpired = searchParams.get('expired') === '1';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e?.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await login(email, password);
      if (user.role === 'admin') {
        navigate('/admin/dashboard');
      } else if (user.role === 'security') {
        navigate('/security/dashboard');
      } else if (user.role === 'pimpinan') {
        navigate('/pimpinan/dashboard');
      } else {
        navigate('/guest-form');
      }
    } catch (err) {
      if (!err.response) {
        setError('Tidak dapat terhubung ke server backend. Periksa koneksi internet Anda atau coba beberapa saat lagi.');
      } else {
        setError(err.response?.data?.message || 'Login gagal. Periksa kembali email dan password.');
      }
    } finally {
      setLoading(false);
    }
  };

  const setDemoCredentials = (demEmail, demPass) => {
    setEmail(demEmail);
    setPassword(demPass);
    setError('');
  };

  const pillInputStyle = {
    width: '100%',
    borderRadius: 9999,
    background: '#f1f5f9',
    border: '1.5px solid #e2e8f0',
    padding: '10px 16px 10px 42px',
    fontSize: '0.84rem',
    fontWeight: 500,
    color: '#0f172a',
    outline: 'none',
    transition: 'background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
  };

  const handleFocusStyle = (e) => {
    e.target.style.background = '#ffffff';
    e.target.style.borderColor = '#047857';
    e.target.style.boxShadow = '0 0 0 3px rgba(4, 120, 87, 0.1)';
  };

  const handleBlurStyle = (e) => {
    e.target.style.background = '#f1f5f9';
    e.target.style.borderColor = '#e2e8f0';
    e.target.style.boxShadow = 'none';
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 16px',
      backgroundColor: '#eef2f6',
    }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        {/* Branding header */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{
            width: 50,
            height: 50,
            borderRadius: 14,
            backgroundColor: '#047857',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            boxShadow: '0 2px 6px rgba(4, 120, 87, 0.2)',
            marginBottom: 14,
          }}>
            <Shield size={26} />
          </div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0f172a', letterSpacing: '-0.015em' }}>
            Buku Tamu Gedung Holding
          </h1>
          <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 4 }}>
            Sistem Informasi Kunjungan & Keamanan Gedung
          </p>
        </div>

        {/* Login Box */}
        <div style={{
          background: '#ffffff',
          borderRadius: 20,
          border: '1px solid #e2e8f0',
          padding: '28px 26px',
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
        }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 20, color: '#0f172a' }}>
            Masuk ke Portal Monitoring
          </h2>

          {isExpired && !error && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '12px 14px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 14,
              color: '#b45309',
              fontSize: '0.8125rem',
              marginBottom: 18,
            }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>Sesi login Anda telah berakhir karena keluar dari browser atau tidak ada aktivitas. Silakan masuk kembali.</span>
            </div>
          )}

          {error && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '12px 14px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 14,
              color: '#b91c1c',
              fontSize: '0.8125rem',
              marginBottom: 20,
            }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0f172a', paddingLeft: 4 }}>
                Email Akun
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', color: '#64748b', pointerEvents: 'none' }} />
                <input
                  type="email"
                  style={pillInputStyle}
                  onFocus={handleFocusStyle}
                  onBlur={handleBlurStyle}
                  placeholder="email@perusahaan.co.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 22 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0f172a', paddingLeft: 4 }}>
                Kata Sandi
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', color: '#64748b', pointerEvents: 'none' }} />
                <input
                  type="password"
                  style={pillInputStyle}
                  onFocus={handleFocusStyle}
                  onBlur={handleBlurStyle}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              style={{
                width: '100%',
                marginBottom: 16,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                border: 'none',
                borderRadius: 9999,
                padding: '12px 24px',
                background: '#047857',
                color: '#ffffff',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: loading ? 'wait' : 'pointer',
                boxShadow: '0 4px 14px rgba(4, 120, 87, 0.22)',
              }}
              disabled={loading}
            >
              <span>{loading ? 'Memverifikasi...' : 'Masuk Sekarang'}</span>
              <ArrowRight size={18} />
            </button>
          </form>

          {/* Quick Demo Role Switcher (only shown in dev or when VITE_ENABLE_DEMO=true) */}
          {(import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO === 'true') && (
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 18, marginTop: 8 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 10, textAlign: 'center', fontWeight: 600 }}>
                AKSES CEPAT DEMO ROLE:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDemoCredentials('adminptpn@gmail.com', 'adminptpn')}
                  style={{ fontSize: '0.8rem', padding: '9px 14px', borderRadius: 9999 }}
                >
                  Super Admin
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDemoCredentials('securityptpn@gmail.com', 'securityptpn')}
                  style={{ fontSize: '0.8rem', padding: '9px 14px', borderRadius: 9999 }}
                >
                  Security Officer
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Public Kiosk Form Shortcut */}
        {(import.meta.env.VITE_GUEST_URL || (import.meta.env.VITE_APP_MODE || 'all') === 'all') && (
          <div style={{ textAlign: 'center', marginTop: 20 }}>
            {import.meta.env.VITE_GUEST_URL ? (
              <a
                href={import.meta.env.VITE_GUEST_URL}
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 22px', borderRadius: 9999, background: '#ffffff' }}
              >
                <QrCode size={16} />
                <span>Kiosk Mandiri: Isi Buku Tamu di Lobby</span>
              </a>
            ) : (
              <Link
                to="/guest-form"
                className="btn btn-outline"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 22px', borderRadius: 9999, background: '#ffffff' }}
              >
                <QrCode size={16} />
                <span>Kiosk Mandiri: Isi Buku Tamu di Lobby</span>
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;
