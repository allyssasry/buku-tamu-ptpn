import React, { useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { notifyLiveDataChange } from '../hooks/useAutoRefresh';
import { CheckCircle2, ArrowLeft, PlusCircle, CreditCard } from 'lucide-react';
import StatusBadge from '../components/StatusBadge';

const GuestSuccess = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const guest = location.state?.guest;
  const message = location.state?.message || "Data kunjungan berhasil dicatat. Silakan menuju pos security untuk verifikasi identitas dan konfirmasi kedatangan.";

  useEffect(() => {
    if (guest?.id) {
      notifyLiveDataChange('guests');
    }
  }, [guest?.id]);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      backgroundColor: '#f8fafc',
    }}>
      <div style={{ width: '100%', maxWidth: 560 }}>
        {/* Success Card */}
        <div className="glass-card" style={{ textAlign: 'center', padding: '28px 20px' }}>
          <div style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: '#ecfdf5',
            border: '1px solid #bbf7d0',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#047857',
            marginBottom: 16,
          }}>
            <CheckCircle2 size={36} />
          </div>

          <h1 style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', marginBottom: 8, letterSpacing: '-0.01em' }}>
            Pendaftaran Kunjungan Berhasil
          </h1>

          <div style={{
            padding: '12px 16px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: 'var(--radius-md)',
            color: '#15803d',
            fontSize: '0.875rem',
            marginBottom: 24,
            lineHeight: 1.5
          }}>
            {message}
          </div>

          {/* Guest Registration Summary */}
          {guest && (
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 'var(--radius-md)',
              padding: '18px',
              textAlign: 'left',
              marginBottom: 24,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12, borderBottom: '1px solid #e2e8f0', paddingBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}>
                    Registrasi #{guest.id}
                  </span>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '2px 8px',
                    borderRadius: 6,
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    background: guest.category === 'magang' ? '#f3e8ff' : (guest.category === 'vendor' ? '#fefce8' : '#ecfdf5'),
                    color: guest.category === 'magang' ? '#6b21a8' : (guest.category === 'vendor' ? '#92400e' : '#047857'),
                    border: guest.category === 'magang' ? '1px solid #e9d5ff' : (guest.category === 'vendor' ? '1px solid #fde68a' : '1px solid #bbf7d0')
                  }}>
                    {guest.category === 'magang' ? 'Peserta Magang' : (guest.category === 'vendor' ? 'Vendor / Kontraktor' : 'Tamu Umum')}
                  </span>
                </div>
                <StatusBadge status={guest.status} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 12, fontSize: '0.875rem' }}>
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Nama {guest.category === 'magang' ? 'Mahasiswa/Siswa' : 'Tamu'}:</div>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{guest.name}</div>
                </div>
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.75rem' }}>{guest.category === 'magang' ? 'Status' : 'Instansi'}:</div>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{guest.institution}</div>
                </div>
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Lantai Tujuan:</div>
                  <div style={{ color: '#0284c7', fontWeight: 600 }}>
                    {guest.destination_floor && guest.destination_floor !== '-' ? guest.destination_floor : 'Diverifikasi oleh Security (Lt. 11)'}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Tujuan Kunjungan:</div>
                  <div style={{ color: '#0f172a' }}>{guest.destination_division}</div>
                </div>
                <div style={{ gridColumn: '1 / -1', background: '#ffffff', border: '1px solid #cbd5e1', padding: '8px 12px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <CreditCard size={18} style={{ color: '#047857' }} />
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Nomor Kartu Akses Fisik:</div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: guest.card_number ? '#0f172a' : '#0284c7' }}>
                      {guest.card_number
                        ? (guest.category === 'magang'
                            ? `Kartu Magang ${guest.card_number}`
                            : (guest.category === 'vendor' ? `Kartu Vendor ${guest.card_number}` : `Kartu Tamu ${guest.card_number}`))
                        : 'Diberikan oleh Security saat verifikasi di Lt. 11'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Checkout Info Box */}
          <div style={{
            background: '#f8fafc',
            border: '1px dashed #cbd5e1',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            marginBottom: 20,
            fontSize: '0.8125rem',
            color: '#475569',
            lineHeight: 1.5,
            textAlign: 'left',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10
          }}>
            <span style={{ fontSize: '1.125rem', lineHeight: 1 }}>ℹ️</span>
            <div>
              <strong style={{ color: '#0f172a' }}>Verifikasi Security Lantai 11 & Check-Out:</strong>
              <br />
              Silakan serahkan identitas fisik (KTP/Kartu Pelajar) Anda kepada petugas security di lantai 11 untuk verifikasi identitas, penentuan lantai tujuan, dan pengambilan kartu akses. Saat akan selesai berkunjung/keluar gedung, silakan kembalikan kartu akses kepada petugas security untuk melakukan <strong>Check-Out</strong>.
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              onClick={() => navigate((import.meta.env.VITE_APP_MODE || 'all') === 'guest' ? '/' : '/guest-form')}
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px' }}
            >
              <PlusCircle size={16} />
              <span>Isi Form Tamu Baru</span>
            </button>

            {(import.meta.env.VITE_APP_MODE || 'all') !== 'guest' && (
              <Link
                to="/login"
                className="btn btn-secondary"
                style={{ width: '100%', padding: '12px' }}
              >
                <ArrowLeft size={16} />
                <span>Kembali ke Halaman Utama</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GuestSuccess;
