import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { notifyLiveDataChange } from '../hooks/useAutoRefresh';
import CameraCapture from '../components/CameraCapture';
import VendorItemsSelect from '../components/VendorItemsSelect';
import { dataUriToBlobInfo } from '../utils/documentHelper';
import {
  Shield,
  User,
  GraduationCap,
  Wrench,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Upload,
  Eye,
  Trash2,
  CheckCircle2,
  CreditCard,
} from 'lucide-react';

/**
 * Inset-label soft pill field matching the clean unified registration card style.
 */
const SoftField = ({
  label,
  required = false,
  children,
  fullWidth = false,
  style = {},
}) => {
  const [focused, setFocused] = useState(false);
  const wrapRef = useRef(null);

  const handleContainerClick = () => {
    const target = wrapRef.current?.querySelector('input, select, textarea');
    if (target && document.activeElement !== target) {
      target.focus();
    }
  };

  return (
    <div
      ref={wrapRef}
      onClick={handleContainerClick}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        gridColumn: fullWidth ? '1 / -1' : undefined,
        background: focused ? '#ffffff' : '#f7f6f2',
        border: focused ? '1.5px solid #047857' : '1.5px solid #eceae3',
        boxShadow: focused ? '0 0 0 3px rgba(4, 120, 87, 0.08)' : 'none',
        borderRadius: 14,
        padding: '8px 14px 10px',
        cursor: 'text',
        transition: 'background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
        ...style,
      }}
    >
      <div
        style={{
          fontSize: '0.6875rem',
          fontWeight: 600,
          color: focused ? '#047857' : '#78716c',
          marginBottom: 2,
          lineHeight: 1.3,
          userSelect: 'none',
        }}
      >
        {label}
        {required && <span style={{ color: '#dc2626', marginLeft: 2 }}>*</span>}
      </div>
      {children}
    </div>
  );
};

const bareControlStyle = {
  width: '100%',
  border: 'none',
  outline: 'none',
  background: 'transparent',
  padding: 0,
  margin: 0,
  fontSize: '0.875rem',
  fontWeight: 500,
  color: '#0f172a',
  lineHeight: 1.45,
};

const GuestForm = () => {
  const navigate = useNavigate();

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    institution: '',
    position: '',
    phone: '',
    email: '',
    address: '',
    notes: '',
    category: 'tamu', // 'tamu' | 'magang' | 'vendor'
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
      if (!formData.meeting_with.trim()) return setError('Bertemu dengan (PIC / Pengawas Lapangan) wajib diisi.');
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
        destination_floor: 'Lantai Penempatan',
        identity_type: 'ID Card',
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
    { key: 'tamu', label: 'Tamu Umum', icon: User },
    { key: 'magang', label: 'Anak Magang', icon: GraduationCap },
    { key: 'vendor', label: 'Vendor', icon: Wrench },
  ];
  const activeIndex = Math.max(0, categoryTabs.findIndex((t) => t.key === formData.category));

  // Progress step pills (matching the clean step status chips at top of reference form)
  const stepPills = isMagang
    ? [
        {
          id: 'step-1',
          label: 'Data & Penempatan',
          done: Boolean(formData.name.trim() && formData.destination_division.trim()),
        },
        {
          id: 'step-2',
          label: 'Foto (Opsional)',
          done: Boolean(formData.guest_photo),
        },
      ]
    : isVendor
    ? [
        {
          id: 'step-1',
          label: 'Data Vendor',
          done: Boolean(formData.name.trim() && formData.institution.trim() && /^\d+$/.test(formData.phone.trim())),
        },
        {
          id: 'step-2',
          label: 'Pekerjaan & Surat',
          done: Boolean(
            formData.meeting_with.trim() &&
              formData.destination_division.trim() &&
              formData.purpose.trim() &&
              formData.work_order_number.trim()
          ),
        },
        {
          id: 'step-3',
          label: 'Barang & Identitas',
          done: Boolean(formData.items_brought_in.trim() && formData.identity_type),
        },
      ]
    : [
        {
          id: 'step-1',
          label: 'Data Tamu',
          done: Boolean(formData.name.trim() && formData.institution.trim() && /^\d+$/.test(formData.phone.trim())),
        },
        {
          id: 'step-2',
          label: 'Tujuan Kunjungan',
          done: Boolean(
            formData.meeting_with.trim() &&
              formData.destination_division.trim() &&
              formData.purpose.trim()
          ),
        },
        {
          id: 'step-3',
          label: 'Identitas & Foto',
          done: Boolean(formData.identity_type),
        },
      ];

  const isFormReady = isMagang
    ? Boolean(formData.name.trim() && formData.destination_division.trim() && formData.consent)
    : isVendor
    ? Boolean(
        formData.name.trim() &&
          formData.institution.trim() &&
          /^\d+$/.test(formData.phone.trim()) &&
          formData.meeting_with.trim() &&
          formData.destination_division.trim() &&
          formData.purpose.trim() &&
          formData.work_order_number.trim() &&
          formData.items_brought_in.trim() &&
          formData.consent
      )
    : Boolean(
        formData.name.trim() &&
          formData.institution.trim() &&
          /^\d+$/.test(formData.phone.trim()) &&
          formData.meeting_with.trim() &&
          formData.destination_division.trim() &&
          formData.purpose.trim() &&
          formData.consent
      );

  const formHeading = isMagang
    ? 'Buku Tamu Anak Magang — Gedung Holding'
    : isVendor
    ? 'Buku Tamu Vendor — Gedung Holding'
    : 'Buku Tamu Umum — Gedung Holding';

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#e9eef4',
        padding: 'clamp(16px, 3vw, 36px) 14px',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 740,
          background: '#ffffff',
          borderRadius: 24,
          boxShadow: '0 22px 50px rgba(15, 23, 42, 0.08), 0 4px 12px rgba(15, 23, 42, 0.04)',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        <form onSubmit={handleSubmit}>
          {/* CARD BODY */}
          <div style={{ padding: 'clamp(20px, 4vw, 30px) clamp(18px, 4vw, 32px) 24px' }}>
            {/* Top Bar: Sliding Category Switcher + Portal Petugas */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              {/* Sliding Pill Switcher */}
              <div
                role="tablist"
                aria-label="Kategori Kunjungan"
                style={{
                  position: 'relative',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  background: '#f3f2ee',
                  border: '1px solid #e7e5de',
                  borderRadius: 9999,
                  padding: 3,
                  width: '100%',
                  maxWidth: 390,
                  boxSizing: 'border-box',
                }}
              >
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 3,
                    bottom: 3,
                    left: 3,
                    width: 'calc((100% - 6px) / 3)',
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
                        padding: '7px 8px',
                        cursor: 'pointer',
                        fontSize: 'clamp(0.72rem, 2.3vw, 0.8125rem)',
                        fontWeight: isActive ? 700 : 500,
                        color: isActive ? '#047857' : '#78716c',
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
                    gap: 5,
                    background: 'transparent',
                    border: '1px solid #e2e8f0',
                    borderRadius: 9999,
                    padding: '6px 12px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#475569',
                    cursor: 'pointer',
                  }}
                >
                  <ArrowLeft size={13} />
                  <span>Portal Petugas</span>
                </button>
              )}
            </div>

            {/* Unified Heading */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 18, marginBottom: 12 }}>
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  background: '#047857',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Shield size={16} />
              </div>
              <h1
                style={{
                  fontSize: 'clamp(1.25rem, 3vw, 1.55rem)',
                  fontWeight: 700,
                  color: '#0f172a',
                  letterSpacing: '-0.02em',
                  margin: 0,
                }}
              >
                {formHeading}
              </h1>
            </div>

            {/* Step / Progress Chips */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
              {stepPills.map((pill, idx) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => scrollToSection(pill.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '5px 12px 5px 7px',
                    borderRadius: 9999,
                    border: pill.done ? '1px solid #047857' : '1px solid #e7e5de',
                    background: pill.done ? '#047857' : '#f7f6f2',
                    color: pill.done ? '#ffffff' : '#64748b',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <span
                    style={{
                      width: 17,
                      height: 17,
                      borderRadius: '50%',
                      background: pill.done ? '#22c55e' : '#ffffff',
                      border: pill.done ? 'none' : '1.5px solid #cbd5e1',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.625rem',
                      fontWeight: 700,
                    }}
                  >
                    {pill.done ? <Check size={11} strokeWidth={3} /> : idx + 1}
                  </span>
                  <span>{pill.label}</span>
                </button>
              ))}
            </div>

            {error && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '11px 14px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: 12,
                  color: '#b91c1c',
                  fontSize: '0.8125rem',
                  fontWeight: 500,
                  marginBottom: 18,
                }}
              >
                <AlertCircle size={17} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {/* ==================== MAGANG ==================== */}
            {isMagang ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div
                  id="step-1"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: 11,
                  }}
                >
                  <SoftField label="Nama Lengkap Siswa / Mahasiswa" required>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Contoh: Muhammad Farhan"
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Divisi / Unit Penempatan Magang" required>
                    <select
                      style={bareControlStyle}
                      value={formData.destination_division}
                      onChange={(e) => handleChange('destination_division', e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Divisi / Unit --</option>
                      {divisionOptions.map((div, i) => (
                        <option key={i} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
                  </SoftField>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: '#f7f6f2',
                    border: '1px solid #eceae3',
                    fontSize: '0.78rem',
                    color: '#475569',
                  }}
                >
                  <CreditCard size={16} color="#047857" style={{ flexShrink: 0 }} />
                  <span>
                    Kartu akses magang (001–050) diberikan otomatis dan diserahkan oleh Security saat verifikasi di Lantai 11.
                  </span>
                </div>

                <div id="step-2">
                  <CameraCapture
                    label="Foto Diri / Wajah Siswa / Mahasiswa Magang (Opsional)"
                    required={false}
                    value={formData.guest_photo}
                    onChange={(photo) => handleChange('guest_photo', photo)}
                    placeholderText="Ambil foto wajah siswa/mahasiswa magang atau upload foto (opsional, boleh dikosongkan)"
                  />
                </div>
              </div>
            ) : isVendor ? (
              /* ==================== VENDOR ==================== */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div
                  id="step-1"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: 11,
                  }}
                >
                  <SoftField label="Nama Lengkap Teknisi / Petugas Vendor" required>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Contoh: Ahmad Rizki"
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Nama Vendor / Perusahaan" required>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Contoh: PT Solusi Teknik Mandiri"
                      value={formData.institution}
                      onChange={(e) => handleChange('institution', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Nomor HP / WhatsApp" required>
                    <input
                      type="tel"
                      inputMode="numeric"
                      style={bareControlStyle}
                      placeholder="Contoh: 081234567890"
                      value={formData.phone}
                      onChange={(e) => handleChange('phone', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                  </SoftField>

                  <SoftField label="Email (Opsional)">
                    <input
                      type="email"
                      style={bareControlStyle}
                      placeholder="teknisi@vendor.com"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                    />
                  </SoftField>

                  <SoftField label="Alamat / Kota Vendor (Opsional)" fullWidth>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Kota domisili kantor vendor"
                      value={formData.address}
                      onChange={(e) => handleChange('address', e.target.value)}
                    />
                  </SoftField>
                </div>

                {/* Step 2: Pekerjaan & Surat Rekomendasi */}
                <div
                  id="step-2"
                  style={{
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: 16,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: 11,
                  }}
                >
                  <SoftField label="Bertemu Dengan (PIC / Pengawas Lapangan)" required>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Nama staff atau penanggung jawab"
                      value={formData.meeting_with}
                      onChange={(e) => handleChange('meeting_with', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Direksi / Divisi / Unit Tujuan" required>
                    <select
                      style={bareControlStyle}
                      value={formData.destination_division}
                      onChange={(e) => handleChange('destination_division', e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Direksi / Divisi / Unit --</option>
                      {divisionOptions.map((div, i) => (
                        <option key={i} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
                  </SoftField>

                  <SoftField label="No. Surat Rekomendasi / Izin Kerja / Surat Tugas" required fullWidth>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Contoh: SR/PTPN/2026/XI/089"
                      value={formData.work_order_number}
                      onChange={(e) => handleChange('work_order_number', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Uraian Pekerjaan / Keperluan Kunjungan" required fullWidth>
                    <textarea
                      rows={2}
                      style={{ ...bareControlStyle, resize: 'vertical' }}
                      placeholder="Jelaskan ruang lingkup pekerjaan teknis, instalasi, atau pemeliharaan..."
                      value={formData.purpose}
                      onChange={(e) => handleChange('purpose', e.target.value)}
                      required
                    />
                  </SoftField>

                  {/* Upload Lampiran Surat Rekomendasi / Izin Kerja */}
                  <div style={{ gridColumn: '1 / -1' }}>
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
                          border: '1.5px dashed #d6d3cb',
                          borderRadius: 14,
                          padding: '14px 16px',
                          background: '#f7f6f2',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 10,
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 10,
                              background: '#ffffff',
                              border: '1px solid #e7e5de',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#047857',
                              flexShrink: 0,
                            }}
                          >
                            <Upload size={16} />
                          </div>
                          <div>
                            <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a' }}>
                              Lampiran Bukti Surat Rekomendasi / Izin Kerja (Opsional)
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#78716c' }}>
                              Unggah file PDF atau Foto (JPG/PNG, maks. 5MB)
                            </div>
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            padding: '6px 12px',
                            borderRadius: 9999,
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            color: '#0f172a',
                          }}
                        >
                          Pilih File
                        </span>
                      </div>
                    ) : (
                      <div
                        style={{
                          border: '1.5px solid #86efac',
                          background: '#f0fdf4',
                          borderRadius: 14,
                          padding: '10px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 8,
                              background:
                                formData.work_order_document.startsWith('data:application/pdf') ||
                                formData.work_order_filename?.toLowerCase().endsWith('.pdf')
                                  ? '#fee2e2'
                                  : '#dbeafe',
                              color:
                                formData.work_order_document.startsWith('data:application/pdf') ||
                                formData.work_order_filename?.toLowerCase().endsWith('.pdf')
                                  ? '#dc2626'
                                  : '#2563eb',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: '0.72rem',
                              flexShrink: 0,
                            }}
                          >
                            {formData.work_order_document.startsWith('data:application/pdf') ||
                            formData.work_order_filename?.toLowerCase().endsWith('.pdf')
                              ? 'PDF'
                              : 'FOTO'}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontSize: '0.8125rem',
                                fontWeight: 600,
                                color: '#0f172a',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {formData.work_order_filename || 'Dokumen Surat Rekomendasi / Izin Kerja'}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#15803d', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle2 size={12} />
                              <span>Siap diverifikasi petugas</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={handlePreviewDocument}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '5px 9px', background: '#ffffff' }}
                          >
                            <Eye size={13} />
                            <span>Lihat</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveDocument}
                            className="btn btn-secondary btn-sm"
                            style={{
                              fontSize: '0.75rem',
                              padding: '5px 9px',
                              color: '#dc2626',
                              background: '#ffffff',
                              borderColor: '#fca5a5',
                            }}
                          >
                            <Trash2 size={13} />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 3: Barang Bawaan, Identitas & Foto */}
                <div
                  id="step-3"
                  style={{
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      background: '#f7f6f2',
                      border: '1.5px solid #eceae3',
                      borderRadius: 14,
                      padding: '10px 14px 12px',
                    }}
                  >
                    <div style={{ fontSize: '0.6875rem', fontWeight: 600, color: '#78716c', marginBottom: 6 }}>
                      Barang Bawaan Masuk (Peralatan Kerja / Material / Tools){' '}
                      <span style={{ color: '#dc2626' }}>*</span>
                    </div>
                    <VendorItemsSelect
                      value={formData.items_brought_in}
                      onChange={(val) => handleChange('items_brought_in', val)}
                      placeholder="-- Pilih Barang Bawaan Masuk (Bisa Pilih Lebih dari 1) --"
                      theme="emerald"
                    />
                  </div>

                  <SoftField label="Jenis Identitas yang Dititipkan ke Security" required>
                    <select
                      style={bareControlStyle}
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
                  </SoftField>

                  <CameraCapture
                    label="Foto Diri / Wajah Teknisi / Petugas Vendor (Opsional)"
                    required={false}
                    value={formData.guest_photo}
                    onChange={(photo) => handleChange('guest_photo', photo)}
                    placeholderText="Ambil foto wajah teknisi/petugas vendor atau upload foto (opsional, boleh dikosongkan)"
                  />
                </div>
              </div>
            ) : (
              /* ==================== TAMU UMUM ==================== */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div
                  id="step-1"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: 11,
                  }}
                >
                  <SoftField label="Nama Lengkap" required>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Contoh: Ir. Budi Santoso"
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Instansi / Perusahaan" required>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Contoh: PT Pupuk Indonesia (Persero)"
                      value={formData.institution}
                      onChange={(e) => handleChange('institution', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Nomor HP / WhatsApp" required>
                    <input
                      type="tel"
                      inputMode="numeric"
                      style={bareControlStyle}
                      placeholder="Contoh: 081234567890"
                      value={formData.phone}
                      onChange={(e) => handleChange('phone', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                  </SoftField>

                  <SoftField label="Email (Opsional)">
                    <input
                      type="email"
                      style={bareControlStyle}
                      placeholder="budi@perusahaan.com"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                    />
                  </SoftField>

                  <SoftField label="Alamat Asal (Opsional)" fullWidth>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Kota / Alamat domisili"
                      value={formData.address}
                      onChange={(e) => handleChange('address', e.target.value)}
                    />
                  </SoftField>
                </div>

                {/* Step 2: Kunjungan */}
                <div
                  id="step-2"
                  style={{
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: 16,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: 11,
                  }}
                >
                  <SoftField label="Bertemu Dengan" required>
                    <input
                      type="text"
                      style={bareControlStyle}
                      placeholder="Nama pejabat / staff yang dituju"
                      value={formData.meeting_with}
                      onChange={(e) => handleChange('meeting_with', e.target.value)}
                      required
                    />
                  </SoftField>

                  <SoftField label="Direksi / Divisi / Unit Tujuan" required>
                    <select
                      style={bareControlStyle}
                      value={formData.destination_division}
                      onChange={(e) => handleChange('destination_division', e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Direksi / Divisi / Unit --</option>
                      {divisionOptions.map((div, i) => (
                        <option key={i} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
                  </SoftField>

                  <SoftField label="Keperluan Kunjungan" required fullWidth>
                    <textarea
                      rows={2}
                      style={{ ...bareControlStyle, resize: 'vertical' }}
                      placeholder="Jelaskan maksud dan tujuan kunjungan secara singkat..."
                      value={formData.purpose}
                      onChange={(e) => handleChange('purpose', e.target.value)}
                      required
                    />
                  </SoftField>
                </div>

                {/* Step 3: Identitas & Foto */}
                <div
                  id="step-3"
                  style={{
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <SoftField label="Jenis Identitas yang Dititipkan ke Security" required>
                    <select
                      style={bareControlStyle}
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
                  </SoftField>

                  <CameraCapture
                    label="Foto Diri / Wajah Tamu (Opsional)"
                    required={false}
                    value={formData.guest_photo}
                    onChange={(photo) => handleChange('guest_photo', photo)}
                    placeholderText="Ambil foto wajah tamu atau upload foto (opsional, boleh dikosongkan)"
                  />
                </div>
              </div>
            )}
          </div>

          {/* TINTED BOTTOM FOOTER BAR (matching reference bottom strip) */}
          <div
            style={{
              background: '#eef5f1',
              borderTop: '1px solid #dce9e2',
              padding: 'clamp(16px, 3vw, 22px) clamp(18px, 4vw, 32px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <div style={{ flex: '1 1 320px', minWidth: 0 }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                Pos Verifikasi: <span style={{ color: '#047857' }}>Lantai 11 (Security)</span>
                <span style={{ fontWeight: 500, fontSize: '0.78rem', color: '#64748b', marginLeft: 8 }}>
                  • Kartu akses diberikan saat tiba
                </span>
              </div>

              <label
                htmlFor="consent-checkbox"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  color: '#475569',
                  lineHeight: 1.45,
                }}
              >
                <input
                  type="checkbox"
                  id="consent-checkbox"
                  checked={formData.consent}
                  onChange={(e) => handleChange('consent', e.target.checked)}
                  style={{
                    width: 15,
                    height: 15,
                    marginTop: 2,
                    accentColor: '#047857',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                  required
                />
                <span>
                  Saya menyetujui penggunaan data kunjungan ini untuk keperluan administrasi dan keamanan gedung holding.
                </span>
              </label>
            </div>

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
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: loading ? 'wait' : 'pointer',
                background: isFormReady ? '#047857' : '#c9c6be',
                color: '#ffffff',
                boxShadow: isFormReady ? '0 4px 12px rgba(4, 120, 87, 0.25)' : 'none',
                transition: 'all 0.2s ease',
                flexShrink: 0,
                width: 'fit-content',
              }}
            >
              <span>{loading ? 'Mengirim Data...' : 'Kirim Data Kunjungan'}</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default GuestForm;
