import React, { useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { notifyLiveDataChange } from '../hooks/useAutoRefresh';
import CameraCapture from '../components/CameraCapture';
import VendorItemsSelect from '../components/VendorItemsSelect';
import SearchableSelect from '../components/SearchableSelect';
import { dataUriToBlobInfo } from '../utils/documentHelper';
import {
  Shield,
  User,
  GraduationCap,
  Wrench,
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Send,
  Upload,
  Eye,
  Trash2,
  CheckCircle2,
  CreditCard,
} from 'lucide-react';

const pillControlStyle = {
  width: '100%',
  borderRadius: 9999,
  background: '#f1f5f9',
  border: '1.5px solid #e2e8f0',
  padding: '10px 16px',
  fontSize: '0.84rem',
  fontWeight: 500,
  color: '#0f172a',
  outline: 'none',
  transition: 'background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
};

const roundedTextareaStyle = {
  ...pillControlStyle,
  borderRadius: 18,
  padding: '12px 16px',
  resize: 'vertical',
  minHeight: 88,
  lineHeight: 1.5,
};

const PillField = ({ label, required = false, children }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <label
      style={{
        fontSize: '0.78rem',
        fontWeight: 600,
        color: '#0f172a',
        paddingLeft: 4,
      }}
    >
      {label}
      {required && <span style={{ color: '#dc2626', marginLeft: 3 }}>*</span>}
    </label>
    {children}
  </div>
);

const SectionCard = ({ title, children, style = {} }) => (
  <div
    style={{
      background: '#ffffff',
      borderRadius: 20,
      border: '1px solid #e2e8f0',
      boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
      padding: '22px 24px',
      display: 'flex',
      flexDirection: 'column',
      gap: 15,
      ...style,
    }}
  >
    <h2
      style={{
        fontSize: '1rem',
        fontWeight: 600,
        color: '#0f172a',
        margin: 0,
        letterSpacing: '-0.01em',
      }}
    >
      {title}
    </h2>
    {children}
  </div>
);

const GuestForm = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialCatParam = searchParams.get('category');
  const hasValidInitialParam = ['tamu', 'magang', 'vendor'].includes(initialCatParam);

  const [hasChosenCategory, setHasChosenCategory] = useState(hasValidInitialParam);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    institution: '',
    position: '',
    phone: '',
    email: '',
    address: '',
    notes: '',
    category: hasValidInitialParam ? initialCatParam : 'tamu', // 'tamu' | 'magang' | 'vendor'
    card_number: '',
    purpose: '',
    work_order_number: '',
    work_order_document: '',
    work_order_filename: '',
    items_brought_in: '',
    items_brought_out: '',
    meeting_with: '',
    destination_division: '',
    destination_floor: '',
    identity_type: 'KTP',
    identity_number: '',
    identity_photo: '',
    guest_photo: '',
    consent: false,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileDocInputRef = useRef(null);

  const handleDocumentChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/');

    if (!isPdf && !isImage) {
      setError('Format dokumen harus berupa file PDF atau Foto (JPG, PNG).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran file dokumen maksimal adalah 5MB.');
      return;
    }

    setError('');

    if (isPdf) {
      const reader = new FileReader();
      reader.onload = () => {
        handleChange('work_order_document', reader.result);
        handleChange('work_order_filename', file.name);
      };
      reader.readAsDataURL(file);
    } else if (isImage) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDim = 1200;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          handleChange('work_order_document', dataUrl);
          handleChange('work_order_filename', file.name || 'foto_surat_tugas.jpg');
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveDocument = () => {
    handleChange('work_order_document', '');
    handleChange('work_order_filename', '');
    if (fileDocInputRef.current) {
      fileDocInputRef.current.value = '';
    }
  };

  const handlePreviewDocument = () => {
    if (!formData.work_order_document) return;
    const info = dataUriToBlobInfo(formData.work_order_document);
    if (info?.blobUrl) {
      window.open(info.blobUrl, '_blank');
    } else {
      window.open(formData.work_order_document, '_blank');
    }
  };

  const handleChange = (field, val) => {
    setFormData((prev) => ({
      ...prev,
      [field]: val,
      ...(field === 'category' && prev.category !== val ? { card_number: '' } : {}),
    }));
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const isMagang = formData.category === 'magang';
    const isVendor = formData.category === 'vendor';

    if (!formData.name.trim()) {
      return setError(
        isMagang
          ? 'Nama lengkap siswa/mahasiswa wajib diisi.'
          : isVendor
            ? 'Nama lengkap teknisi / petugas vendor wajib diisi.'
            : 'Nama lengkap wajib diisi.'
      );
    }

    if (isMagang) {
      if (!formData.destination_division.trim()) {
        return setError('Divisi / Unit penempatan magang wajib dipilih.');
      }
      if (!formData.consent) {
        return setError('Persetujuan penggunaan data wajib dicentang.');
      }
    } else if (isVendor) {
      if (!formData.institution.trim()) return setError('Nama vendor / perusahaan wajib diisi.');
      if (!formData.phone.trim()) return setError('Nomor HP / WhatsApp teknisi/vendor wajib diisi.');
      if (!/^\d+$/.test(formData.phone.trim())) return setError('Nomor HP / WhatsApp hanya boleh berisi angka.');
      if (!formData.destination_division.trim()) return setError('Direksi / Divisi / Unit tujuan wajib dipilih.');
      if (!formData.purpose.trim()) return setError('Uraian pekerjaan teknis wajib diisi.');
      if (!formData.work_order_number.trim()) return setError('Nomor Surat Rekomendasi / Izin Kerja / Surat Tugas wajib diisi.');
      if (!formData.items_brought_in.trim()) return setError('Daftar barang bawaan masuk wajib dipilih.');
      if (!formData.consent) return setError('Persetujuan penggunaan data wajib dicentang.');
    } else {
      if (!formData.institution.trim()) return setError('Instansi / Perusahaan wajib diisi.');
      if (!formData.phone.trim()) return setError('Nomor HP / WhatsApp wajib diisi.');
      if (!/^\d+$/.test(formData.phone.trim())) return setError('Nomor HP / WhatsApp hanya boleh berisi angka.');
      if (!formData.purpose.trim()) return setError('Keperluan kunjungan wajib diisi.');
      if (!formData.meeting_with.trim()) return setError('Bertemu dengan wajib diisi.');
      if (!formData.destination_division.trim()) return setError('Direksi / Divisi / Unit yang dituju wajib dipilih.');
      if (!formData.consent) return setError('Persetujuan penggunaan data wajib dicentang.');
    }

    setLoading(true);

    let payload;
    if (isMagang) {
      payload = {
        ...formData,
        notes: null,
        institution: formData.institution.trim() || 'Siswa / Mahasiswa Magang',
        purpose: formData.purpose.trim() || 'Kegiatan Magang / PKL',
        meeting_with: formData.meeting_with.trim() || `Pembimbing ${formData.destination_division}`,
        destination_floor: '-',
        identity_type: 'ID Card',
        identity_number: null,
        card_number: null,
      };
    } else if (isVendor) {
      payload = {
        ...formData,
        notes: null,
        meeting_with: '-',
        destination_floor: '-',
        identity_number: null,
        card_number: null,
      };
    } else {
      payload = {
        ...formData,
        notes: null,
        destination_floor: '-',
        identity_number: null,
        card_number: null,
      };
    }

    try {
      const res = await api.post('/guests', payload, { timeout: 45000 });
      notifyLiveDataChange('guests');
      navigate('/guest-success', {
        state: {
          guest: res.data.guest,
          message: res.data.message,
        },
      });
    } catch (err) {
      console.error(err);
      if (!err.response) {
        setError(
          err.code === 'ECONNABORTED'
            ? 'Koneksi ke server melebihi batas waktu (timeout). Server mungkin sedang memulai (cold start), silakan coba kirim kembali dalam beberapa detik.'
            : 'Tidak dapat terhubung ke server backend atau ukuran foto melebihi batas. Pastikan koneksi internet aktif dan silakan coba lagi.'
        );
      } else {
        const valErrors = err.response.data?.errors;
        if (valErrors && Object.keys(valErrors).length > 0) {
          const firstField = Object.keys(valErrors)[0];
          const errorMsg = valErrors[firstField]?.[0] || err.response.data?.message;
          setError(errorMsg);
        } else if (err.response.status === 413) {
          setError('Ukuran data / foto terlalu besar. Silakan unggah ulang dengan ukuran lebih kecil.');
        } else if (err.response.status >= 500) {
          setError('Terjadi gangguan pada server saat menyimpan data kunjungan. Silakan coba kembali beberapa saat lagi.');
        } else {
          setError(err.response.data?.message || 'Gagal menyimpan data kunjungan. Silakan periksa kembali kelengkapan form.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const divisionOptions = [
    'Direktur SDM dan Umum',
    'Direktur Keuangan dan Manajemen Risiko',
    'Direktur Aset',
    'Direktur Produksi dan Pengembangan',
    'Direktur Bisnis',
    'Divisi Akuntansi dan Perpajakan',
    'Divisi Aneka Tanaman',
    'Divisi Hubungan Kelembagaan dan Hukum',
    'Divisi Manajemen Risiko',
    'Divisi Keuangan Strategis dan Anggaran',
    'Divisi Kelapa Sawit dan Karet',
    'Divisi Manajemen Aset',
    'Divisi Strategi dan Pengembangan SDM',
    'Divisi Operasional SDM',
    'Divisi Pengadaan dan Umum',
    'PMO Pengembangan Komoditi dan Hilirisasi',
    'Divisi Transformasi Digital',
    'Divisi Pemasaran dan Penjualan',
    'Divisi Strategi dan Manajemen Kinerja Korporasi',
  ];

  const isMagang = formData.category === 'magang';
  const isVendor = formData.category === 'vendor';

  const categoryTabs = [
    { key: 'tamu', label: 'Tamu Umum', icon: User, desc: 'Kunjungan dinas, rapat, atau tamu instansi' },
    { key: 'magang', label: 'Anak Magang', icon: GraduationCap, desc: 'Siswa / mahasiswa program magang & PKL' },
    { key: 'vendor', label: 'Vendor', icon: Wrench, desc: 'Teknisi, kontraktor, dan pekerjaan lapangan' },
  ];
  const activeIndex = Math.max(0, categoryTabs.findIndex((t) => t.key === formData.category));

  const handleChooseInitialCategory = (catKey) => {
    setError('');
    handleChange('category', catKey);
    setHasChosenCategory(true);
  };

  if (!hasChosenCategory) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          backgroundColor: '#eef2f6',
          padding: 'clamp(18px, 3vw, 32px) 16px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ maxWidth: 1020, width: '100%', margin: '0 auto', flex: 1, display: 'flex', flexDirection: 'column' }}>
          {/* Header Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 14,
              marginBottom: 28,
              minHeight: 52,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  background: '#047857',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Shield size={22} />
              </div>
              <div>
                <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0, letterSpacing: '-0.015em' }}>
                  Buku Tamu Gedung Holding
                </h1>
                <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '2px 0 0 0' }}>
                  Sistem Informasi Kunjungan &amp; Keamanan Gedung
                </p>
              </div>
            </div>

            {(import.meta.env.VITE_APP_MODE || 'all') !== 'guest' && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 9999,
                  padding: '8px 14px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                <ArrowLeft size={13} />
                <span>Portal Petugas</span>
              </button>
            )}
          </div>

          {/* Centered Category Chooser Card matching wireframe */}
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', paddingBottom: 32 }}>
            <div
              style={{
                width: '100%',
                maxWidth: 680,
                background: '#ffffff',
                borderRadius: 24,
                border: '1px solid #e2e8f0',
                boxShadow: '0 8px 28px rgba(15, 23, 42, 0.05)',
                padding: 'clamp(28px, 5vw, 44px) clamp(20px, 5vw, 48px)',
                textAlign: 'center',
              }}
            >
              <h2
                style={{
                  fontSize: 'clamp(1.125rem, 2.5vw, 1.35rem)',
                  fontWeight: 700,
                  color: '#0f172a',
                  margin: '0 0 6px 0',
                  letterSpacing: '-0.015em',
                }}
              >
                Pilih Kategori Kunjungan
              </h2>
              <p
                style={{
                  fontSize: '0.84rem',
                  color: '#64748b',
                  margin: '0 0 28px 0',
                }}
              >
                Silakan pilih kategori kunjungan untuk melanjutkan pengisian formulir
              </p>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 16,
                  maxWidth: 440,
                  margin: '0 auto',
                }}
              >
                {categoryTabs.map((tab) => {
                  const IconComp = tab.icon;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => handleChooseInitialCategory(tab.key)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 14,
                        padding: '15px 22px',
                        borderRadius: 9999,
                        background: '#f1f5f9',
                        border: '1.5px solid #e2e8f0',
                        color: '#0f172a',
                        cursor: 'pointer',
                        transition: 'all 0.16s ease',
                        textAlign: 'left',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = '#ecfdf5';
                        e.currentTarget.style.borderColor = '#047857';
                        e.currentTarget.style.color = '#047857';
                        e.currentTarget.style.transform = 'translateY(-1px)';
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(4, 120, 87, 0.12)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = '#f1f5f9';
                        e.currentTarget.style.borderColor = '#e2e8f0';
                        e.currentTarget.style.color = '#0f172a';
                        e.currentTarget.style.transform = 'none';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <span
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            color: '#047857',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <IconComp size={16} />
                        </span>
                        <span style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                          {tab.label}
                        </span>
                      </span>
                      <ChevronRight size={18} style={{ color: '#94a3b8', flexShrink: 0 }} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        height: '100dvh',
        overflowY: 'scroll',
        overflowX: 'hidden',
        scrollbarGutter: 'stable',
        backgroundColor: '#eef2f6',
        padding: 'clamp(18px, 3vw, 32px) 16px',
      }}
    >
      <div style={{ maxWidth: 1020, margin: '0 auto' }}>
        {/* Header Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
            marginBottom: 20,
            minHeight: 52,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                background: '#047857',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Shield size={22} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0, letterSpacing: '-0.015em' }}>
                Buku Tamu Gedung Holding
              </h1>
              <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '2px 0 0 0' }}>
                Registrasi Tamu Umum, Anak Magang, dan Vendor / Kontraktor
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', maxWidth: '100%' }}>
            <button
              type="button"
              onClick={() => {
                setError('');
                setHasChosenCategory(false);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 9999,
                padding: '8px 14px',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={13} />
              <span>Ganti Kategori</span>
            </button>

            {/* Sliding Pill Switcher */}
            <div
              role="tablist"
              aria-label="Kategori Kunjungan"
              style={{
                position: 'relative',
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                background: '#e2e8f0',
                borderRadius: 9999,
                padding: 4,
                width: 360,
                maxWidth: '100%',
                flexShrink: 0,
                boxSizing: 'border-box',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 4,
                  bottom: 4,
                  left: 4,
                  width: 'calc((100% - 8px) / 3)',
                  borderRadius: 9999,
                  background: '#ffffff',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.10)',
                  transform: `translateX(${activeIndex * 100}%)`,
                  transition: 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)',
                  pointerEvents: 'none',
                }}
              />
              {categoryTabs.map((tab) => {
                const IconComp = tab.icon;
                const isActive = formData.category === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleChange('category', tab.key)}
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      border: 'none',
                      background: 'transparent',
                      borderRadius: 9999,
                      padding: '8px 10px',
                      cursor: 'pointer',
                      fontSize: '0.78rem',
                      fontWeight: isActive ? 600 : 500,
                      color: isActive ? '#047857' : '#475569',
                      transition: 'color 0.2s ease',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <IconComp size={14} style={{ flexShrink: 0 }} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {(import.meta.env.VITE_APP_MODE || 'all') !== 'guest' && (
              <button
                type="button"
                onClick={() => navigate('/login')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 9999,
                  padding: '8px 14px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                <ArrowLeft size={13} />
                <span>Portal Petugas</span>
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '12px 16px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 16,
              color: '#b91c1c',
              fontSize: '0.875rem',
              marginBottom: 18,
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* ==================== ANAK MAGANG ==================== */}
          {isMagang ? (
            <SectionCard title="Informasi & Foto Diri Anak Magang">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
                  gap: 16,
                  alignItems: 'end',
                }}
              >
                <PillField label="Nama Lengkap Siswa / Mahasiswa" required>
                  <input
                    type="text"
                    style={pillControlStyle}
                    onFocus={handleFocusStyle}
                    onBlur={handleBlurStyle}
                    placeholder="Contoh: Muhammad Farhan"
                    value={formData.name}
                    onChange={(e) => handleChange('name', e.target.value)}
                    required
                  />
                </PillField>

                <PillField label="Divisi / Unit Penempatan Magang" required>
                  <SearchableSelect
                    options={divisionOptions}
                    value={formData.destination_division}
                    onChange={(val) => handleChange('destination_division', val)}
                    placeholder="-- Pilih atau ketik Divisi / Unit Penempatan --"
                  />
                </PillField>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 16,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: '0.78rem',
                  color: '#475569',
                  lineHeight: 1.45,
                }}
              >
                <CreditCard size={18} color="#047857" style={{ flexShrink: 0 }} />
                <span>
                  Kartu akses magang fisik (001 - 050) diberikan otomatis dan diserahkan oleh petugas Security saat verifikasi di Lantai 11.
                </span>
              </div>

              <CameraCapture
                label="Foto Diri / Wajah Siswa / Mahasiswa Magang (Opsional)"
                required={false}
                value={formData.guest_photo}
                onChange={(photo) => handleChange('guest_photo', photo)}
                placeholderText="Ambil foto wajah siswa/mahasiswa magang atau upload foto (opsional, boleh dikosongkan)"
              />
            </SectionCard>
          ) : isVendor ? (
            /* ==================== VENDOR ==================== */
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))',
                  gap: 18,
                  alignItems: 'stretch',
                }}
              >
                <SectionCard title="Informasi Vendor & Teknisi">
                  <PillField label="Nama Lengkap Teknisi / Petugas Vendor" required>
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Contoh: Ahmad Rizki"
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      required
                    />
                  </PillField>

                  <PillField label="Nama Vendor / Perusahaan" required>
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Contoh: PT Solusi Teknik Mandiri"
                      value={formData.institution}
                      onChange={(e) => handleChange('institution', e.target.value)}
                      required
                    />
                  </PillField>

                  <PillField label="Nomor HP / WhatsApp" required>
                    <input
                      type="tel"
                      inputMode="numeric"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Contoh: 081234567890"
                      value={formData.phone}
                      onChange={(e) => handleChange('phone', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                  </PillField>

                  <PillField label="Email (Opsional)">
                    <input
                      type="email"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="teknisi@vendor.com"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                    />
                  </PillField>

                  <PillField label="Alamat / Kota Vendor (Opsional)">
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Kota domisili kantor vendor"
                      value={formData.address}
                      onChange={(e) => handleChange('address', e.target.value)}
                    />
                  </PillField>
                </SectionCard>

                <SectionCard title="Informasi Pekerjaan & Surat Izin Kerja">
                  <PillField label="Direksi / Divisi / Unit Tujuan" required>
                    <SearchableSelect
                      options={divisionOptions}
                      value={formData.destination_division}
                      onChange={(val) => handleChange('destination_division', val)}
                      placeholder="-- Pilih atau ketik Direksi / Divisi / Unit --"
                    />
                  </PillField>

                  <PillField label="No. Surat Rekomendasi / Izin Kerja / Surat Tugas" required>
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Contoh: SR/PTPN/2026/XI/089"
                      value={formData.work_order_number}
                      onChange={(e) => handleChange('work_order_number', e.target.value)}
                      required
                    />
                  </PillField>

                  <PillField label="Uraian Pekerjaan / Keperluan Kunjungan" required>
                    <textarea
                      rows={3}
                      style={roundedTextareaStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Jelaskan ruang lingkup pekerjaan teknis, instalasi, atau pemeliharaan..."
                      value={formData.purpose}
                      onChange={(e) => handleChange('purpose', e.target.value)}
                      required
                    />
                  </PillField>

                  {/* Upload Lampiran Surat Rekomendasi / Izin Kerja */}
                  <div>
                    <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a', marginBottom: 6, paddingLeft: 4 }}>
                      Lampiran Bukti Surat Rekomendasi / Izin Kerja (Opsional)
                    </div>
                    <input
                      type="file"
                      ref={fileDocInputRef}
                      style={{ display: 'none' }}
                      accept="application/pdf,image/*"
                      onChange={handleDocumentChange}
                    />
                    {!formData.work_order_document ? (
                      <div
                        onClick={() => fileDocInputRef.current?.click()}
                        style={{
                          border: '1.5px dashed #cbd5e1',
                          borderRadius: 18,
                          padding: '12px 16px',
                          background: '#f8fafc',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <Upload size={16} color="#047857" style={{ flexShrink: 0 }} />
                          <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                            Unggah PDF atau Foto (maks. 5MB)
                          </span>
                        </div>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            padding: '5px 12px',
                            borderRadius: 9999,
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            color: '#0f172a',
                            flexShrink: 0,
                          }}
                        >
                          Pilih File
                        </span>
                      </div>
                    ) : (
                      <div
                        style={{
                          border: '1px solid #86efac',
                          background: '#f0fdf4',
                          borderRadius: 18,
                          padding: '10px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                          <CheckCircle2 size={16} color="#047857" style={{ flexShrink: 0 }} />
                          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {formData.work_order_filename || 'Dokumen Terlampir'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button type="button" onClick={handlePreviewDocument} className="btn btn-secondary btn-sm">
                            <Eye size={13} />
                            <span>Lihat</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveDocument}
                            className="btn btn-secondary btn-sm"
                            style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </SectionCard>
              </div>

              <SectionCard title="Barang Bawaan, Identitas & Foto Diri">
                <div>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6, paddingLeft: 4 }}>
                    Barang Bawaan Masuk (Peralatan / Tools) <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <VendorItemsSelect
                    value={formData.items_brought_in}
                    onChange={(val) => handleChange('items_brought_in', val)}
                    placeholder="-- Pilih Barang Bawaan Masuk (Bisa Lebih dari 1) --"
                    theme="emerald"
                  />
                </div>

                <PillField label="Jenis Identitas yang Dititipkan ke Security" required>
                  <select
                    style={pillControlStyle}
                    onFocus={handleFocusStyle}
                    onBlur={handleBlurStyle}
                    value={formData.identity_type}
                    onChange={(e) => handleChange('identity_type', e.target.value)}
                    required
                  >
                    <option value="KTP">KTP (Kartu Tanda Penduduk)</option>
                    <option value="SIM">SIM (Surat Izin Mengemudi)</option>
                    <option value="ID Card">ID Card Vendor / Pegawai</option>
                    <option value="Passport">Passport</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </PillField>

                <CameraCapture
                  label="Foto Diri / Wajah Teknisi / Petugas Vendor (Opsional)"
                  required={false}
                  value={formData.guest_photo}
                  onChange={(photo) => handleChange('guest_photo', photo)}
                  placeholderText="Ambil foto wajah teknisi/petugas vendor atau upload foto (opsional, boleh dikosongkan)"
                />

                <div
                  style={{
                    background: '#fefce8',
                    border: '1px solid #fde68a',
                    borderRadius: 16,
                    padding: '12px 14px',
                    fontSize: '0.78rem',
                    color: '#854d0e',
                    lineHeight: 1.45,
                  }}
                >
                  Kartu akses vendor (001 - 050) &amp; pemeriksaan barang masuk dilakukan oleh petugas Security di Lantai 11.
                </div>
              </SectionCard>
            </>
          ) : (
            /* ==================== TAMU UMUM ==================== */
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))',
                  gap: 18,
                  alignItems: 'stretch',
                }}
              >
                <SectionCard title="Informasi Tamu">
                  <PillField label="Nama Lengkap" required>
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Contoh: Ir. Budi Santoso"
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      required
                    />
                  </PillField>

                  <PillField label="Instansi / Perusahaan" required>
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Contoh: PT Pupuk Indonesia (Persero)"
                      value={formData.institution}
                      onChange={(e) => handleChange('institution', e.target.value)}
                      required
                    />
                  </PillField>

                  <PillField label="Nomor HP / WhatsApp" required>
                    <input
                      type="tel"
                      inputMode="numeric"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Contoh: 081234567890"
                      value={formData.phone}
                      onChange={(e) => handleChange('phone', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                  </PillField>

                  <PillField label="Email (Opsional)">
                    <input
                      type="email"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="budi@perusahaan.com"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                    />
                  </PillField>

                  <PillField label="Alamat Asal (Opsional)">
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Kota / Alamat domisili"
                      value={formData.address}
                      onChange={(e) => handleChange('address', e.target.value)}
                    />
                  </PillField>
                </SectionCard>

                <SectionCard title="Informasi Kunjungan">
                  <PillField label="Bertemu Dengan" required>
                    <input
                      type="text"
                      style={pillControlStyle}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Nama pejabat / staff yang dituju"
                      value={formData.meeting_with}
                      onChange={(e) => handleChange('meeting_with', e.target.value)}
                      required
                    />
                  </PillField>

                  <PillField label="Direksi / Divisi / Unit Tujuan" required>
                    <SearchableSelect
                      options={divisionOptions}
                      value={formData.destination_division}
                      onChange={(val) => handleChange('destination_division', val)}
                      placeholder="-- Pilih atau ketik Direksi / Divisi / Unit --"
                    />
                  </PillField>

                  <PillField label="Keperluan Kunjungan" required>
                    <textarea
                      rows={5}
                      style={{ ...roundedTextareaStyle, minHeight: 150 }}
                      onFocus={handleFocusStyle}
                      onBlur={handleBlurStyle}
                      placeholder="Jelaskan maksud dan tujuan kunjungan secara singkat..."
                      value={formData.purpose}
                      onChange={(e) => handleChange('purpose', e.target.value)}
                      required
                    />
                  </PillField>
                </SectionCard>
              </div>

              <SectionCard title="Identitas & Foto Diri Tamu">
                <PillField label="Jenis Identitas yang Dititipkan ke Security" required>
                  <select
                    style={pillControlStyle}
                    onFocus={handleFocusStyle}
                    onBlur={handleBlurStyle}
                    value={formData.identity_type}
                    onChange={(e) => handleChange('identity_type', e.target.value)}
                    required
                  >
                    <option value="KTP">KTP (Kartu Tanda Penduduk)</option>
                    <option value="SIM">SIM (Surat Izin Mengemudi)</option>
                    <option value="ID Card">ID Card Pegawai / Mitra</option>
                    <option value="Passport">Passport</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </PillField>

                <CameraCapture
                  label="Foto Diri / Wajah Tamu (Opsional)"
                  required={false}
                  value={formData.guest_photo}
                  onChange={(photo) => handleChange('guest_photo', photo)}
                  placeholderText="Ambil foto wajah tamu atau upload foto (opsional, boleh dikosongkan)"
                />

                <div
                  style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: 16,
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: '0.78rem',
                    color: '#166534',
                    lineHeight: 1.45,
                  }}
                >
                  <CreditCard size={18} color="#047857" style={{ flexShrink: 0 }} />
                  <span>
                    Nomor kartu akses (001 - 050) &amp; penentuan lantai tujuan diverifikasi oleh petugas Security di Lantai 11.
                  </span>
                </div>
              </SectionCard>
            </>
          )}

          {/* Consent & Submit Card */}
          <div
            style={{
              background: '#ffffff',
              borderRadius: 20,
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
              padding: '18px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <label
              htmlFor="consent-checkbox"
              style={{
                flex: '1 1 340px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                cursor: 'pointer',
                fontSize: '0.8125rem',
                color: '#475569',
                lineHeight: 1.5,
              }}
            >
              <input
                type="checkbox"
                id="consent-checkbox"
                checked={formData.consent}
                onChange={(e) => handleChange('consent', e.target.checked)}
                style={{ width: 18, height: 18, marginTop: 2, accentColor: '#047857', cursor: 'pointer', flexShrink: 0 }}
                required
              />
              <span style={{ fontSize: '0.78rem' }}>
                <strong style={{ color: '#0f172a', fontWeight: 600 }}>Persetujuan Data Kunjungan:</strong> Saya menyetujui penggunaan data kunjungan ini untuk keperluan administrasi dan keamanan di lingkungan gedung holding.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                border: 'none',
                borderRadius: 9999,
                padding: '12px 26px',
                background: '#047857',
                color: '#ffffff',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: loading ? 'wait' : 'pointer',
                boxShadow: '0 4px 14px rgba(4, 120, 87, 0.22)',
                flexShrink: 0,
              }}
            >
              <Send size={16} />
              <span>{loading ? 'Mengirim Data...' : 'Kirim Data Kunjungan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default GuestForm;
