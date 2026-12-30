import React, { useState, useEffect } from 'react';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';
import ImageModal from '../components/ImageModal';
import CustomSelect from '../components/CustomSelect';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getWibDateString } from '../utils/dateTime';
import {
  FileSpreadsheet,
  FileText,
  Users,
  ShieldCheck,
  Clock,
  Eye,
  AlertTriangle,
  GraduationCap,
  CreditCard,
  RefreshCw
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';

const formatWibDateTime = (val) => {
  if (!val) return '-';
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  return (
    d.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  );
};

const formatPeriodLabel = (period, selectedDate, startDate, endDate) => {
  if (period === 'date') {
    if (!selectedDate) return 'Pilih Tanggal';
    const d = new Date(`${selectedDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return `Tanggal ${selectedDate}`;
    return `Tanggal ${d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}`;
  }
  if (period === 'today') return 'Hari Ini';
  if (period === 'this_week') return 'Minggu Ini';
  if (period === 'this_month') return 'Bulan Ini';
  if (period === 'all') return 'Semua Waktu';
  if (period === 'custom') return `${startDate || '-'} s/d ${endDate || '-'}`;
  return period || '-';
};

const formatCategoryLabel = (cat) => {
  if (cat === 'tamu') return 'Tamu Umum';
  if (cat === 'magang') return 'Anak Magang / PKL';
  if (cat === 'vendor') return 'Vendor / Kontraktor';
  return 'Semua Kategori';
};

const fetchImageAsJpegDataUrl = async (url) => {
  if (!url) return null;
  try {
    const res = await api.get(url, { responseType: 'blob', timeout: 15000 });
    const blob = res.data;
    if (!blob || blob.size === 0) return null;

    const objectUrl = URL.createObjectURL(blob);
    try {
      const dims = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 480;
          let w = img.naturalWidth || img.width || 320;
          let h = img.naturalHeight || img.height || 240;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', 0.82),
            width: w,
            height: h,
          });
        };
        img.onerror = reject;
        img.src = objectUrl;
      });
      return dims;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
};

const ReportsPage = () => {
  const [activeTab, setActiveTab] = useState('guests');
  const [period, setPeriod] = useState('date');
  const [selectedDate, setSelectedDate] = useState(() => getWibDateString());
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all', 'tamu', 'magang', 'vendor'
  const [officerFilter, setOfficerFilter] = useState('all');
  const [officerOptions, setOfficerOptions] = useState([]);

  const [guestReport, setGuestReport] = useState(null);
  const [securityReport, setSecurityReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [photoModal, setPhotoModal] = useState({ isOpen: false, src: '', title: '' });

  useEffect(() => {
    api.get('/security-officers', { params: { _ts: Date.now() } })
      .then((res) => {
        const names = (Array.isArray(res.data) ? res.data : [])
          .map((o) => String(o.name || '').trim())
          .filter(Boolean);
        if (names.length > 0) {
          setOfficerOptions((prev) => Array.from(new Set([...prev, ...names])).sort((a, b) => a.localeCompare(b, 'id')));
        }
      })
      .catch(() => {});
  }, []);

  const fetchReports = async () => {
    try {
      setLoading(true);
      setErrorMessage('');
      const params = {
        period,
        date: period === 'date' && selectedDate ? selectedDate : undefined,
        start_date: period === 'custom' ? startDate : undefined,
        end_date: period === 'custom' ? endDate : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        officer_name: activeTab === 'security' && officerFilter !== 'all' ? officerFilter : undefined,
        _ts: Date.now(),
      };

      if (activeTab === 'guests') {
        const res = await api.get('/reports/guests', { params, timeout: 30000 });
        setGuestReport(res.data);
      } else {
        const res = await api.get('/reports/security', { params, timeout: 30000 });
        setSecurityReport(res.data);
        if (Array.isArray(res.data?.available_officers)) {
          setOfficerOptions((prev) =>
            Array.from(new Set([...prev, ...res.data.available_officers])).sort((a, b) => a.localeCompare(b, 'id'))
          );
        }
      }
    } catch (err) {
      console.error("Gagal memuat rekap laporan:", err);
      setErrorMessage(
        err.code === 'ECONNABORTED'
          ? 'Koneksi ke server laporan melebihi batas waktu (timeout). Silakan coba muat ulang.'
          : (err.response?.data?.message || 'Gagal memuat rekapitulasi data laporan dari server.')
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [activeTab, period, selectedDate, startDate, endDate, statusFilter, categoryFilter, officerFilter]);

  const exportGuestsExcel = () => {
    if (!guestReport?.data) return;
    const excelRows = guestReport.data.map((g) => ({
      'ID Registrasi': g.id,
      'Waktu Pengisian': new Date(g.submitted_at).toLocaleString('id-ID'),
      'Kategori': g.category === 'magang' ? 'Anak Magang / PKL' : (g.category === 'vendor' ? 'Vendor / Kontraktor' : 'Tamu Umum'),
      'Nama Pengunjung': g.name,
      'Instansi / Kampus': g.institution,
      'No. Kartu Akses': g.card_number || '-',
      'No. Surat Rekomendasi / Izin Kerja': g.work_order_number || '-',
      'Barang Bawaan Masuk': g.items_brought_in || '-',
      'Barang Bawaan Keluar': g.items_brought_out || '-',
      'Jabatan / Jurusan': g.position || '-',
      'Nomor HP': g.phone || '-',
      'Keperluan': g.purpose,
      'Bertemu': g.meeting_with,
      'Divisi': g.destination_division,
      'Lantai': g.destination_floor,
      'Jenis Identitas': g.identity_type,
      'Nomor Identitas': g.identity_number,
      'Status': g.status,
      'Waktu Diverifikasi': g.verified_at ? new Date(g.verified_at).toLocaleString('id-ID') : '-',
      'Waktu Check-In': g.check_in_at ? new Date(g.check_in_at).toLocaleString('id-ID') : '-',
      'Waktu Check-Out': g.check_out_at ? new Date(g.check_out_at).toLocaleString('id-ID') : '-',
    }));

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Tamu, Magang & Vendor");
    XLSX.writeFile(wb, `Laporan_Rekap_Kunjungan_${getWibDateString()}.xlsx`);
  };

  const exportGuestsPDF = () => {
    if (!guestReport?.data) return;
    const doc = new jsPDF('landscape');
    doc.setFontSize(16);
    doc.text("HOLDING MONITORING SYSTEM - REKAP LAPORAN BUKU TAMU, MAGANG & VENDOR", 14, 15);
    doc.setFontSize(10);
    const periodLabel = formatPeriodLabel(period, selectedDate, startDate, endDate);
    const categoryLabel = formatCategoryLabel(categoryFilter);
    doc.text(`Periode: ${periodLabel} | Kategori: ${categoryLabel} | Dicetak: ${formatWibDateTime(new Date())}`, 14, 22);

    const headers = [[
      "No",
      "Waktu Daftar",
      "Waktu Check-Out",
      "Kategori",
      "Nama Pengunjung",
      "Instansi / Vendor",
      "No. Kartu",
      "Tujuan",
      "Lantai",
      "Status",
    ]];
    const data = guestReport.data.map((g, i) => {
      const checkoutSource = g.check_out_at || (g.status === 'Sudah Keluar' ? g.updated_at : null);
      const cleanFloor =
        g.destination_floor && g.destination_floor !== '-' && g.destination_floor !== 'Lantai Penempatan'
          ? g.destination_floor
          : '-';
      return [
        i + 1,
        formatWibDateTime(g.submitted_at),
        checkoutSource ? formatWibDateTime(checkoutSource) : '-',
        g.category === 'magang' ? 'Magang' : (g.category === 'vendor' ? 'Vendor' : 'Tamu'),
        g.name,
        g.institution,
        g.card_number || '-',
        `${g.meeting_with} (${g.destination_division})`,
        cleanFloor,
        g.status,
      ];
    });

    autoTable(doc, {
      startY: 28,
      head: headers,
      body: data,
      theme: 'grid',
      styles: { fontSize: 7.5 },
      headStyles: { fillColor: [4, 120, 87] },
    });

    doc.save(`Laporan_Buku_Tamu_Magang_${getWibDateString()}.pdf`);
  };

  const exportSecurityExcel = () => {
    if (!securityReport?.data) return;
    const excelRows = securityReport.data.map((l) => ({
      'ID Log': l.id,
      'Tanggal & Jam': new Date(l.checked_at).toLocaleString('id-ID'),
      'Petugas Security': l.security?.name || '-',
      'Gedung': l.area?.building?.name || 'Agro Plaza',
      'Area': l.area?.name || '-',
      'Lantai': l.area?.floor || '-',
      'Status Kondisi': l.status,
      'Deskripsi': l.description,
      'Foto Dokumentasi': l.photo_url || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Security Book");
    XLSX.writeFile(wb, `Laporan_Security_Book_${getWibDateString()}.xlsx`);
  };

  const exportSecurityPDF = async () => {
    if (!securityReport?.data || exportingPdf) return;
    setExportingPdf(true);
    try {
      const rows = securityReport.data;
      const loadedPhotos = await Promise.all(
        rows.map((l) => (l.photo_url ? fetchImageAsJpegDataUrl(l.photo_url) : Promise.resolve(null)))
      );

      const doc = new jsPDF('landscape');
      doc.setFontSize(16);
      doc.text("HOLDING MONITORING SYSTEM - REKAP SECURITY BOOK & PATROLI", 14, 15);
      doc.setFontSize(10);
      const periodLabel = formatPeriodLabel(period, selectedDate, startDate, endDate);
      const officerLabel = officerFilter !== 'all' ? officerFilter : 'Semua Security';
      doc.text(`Periode: ${periodLabel} | Petugas: ${officerLabel} | Dicetak: ${formatWibDateTime(new Date())}`, 14, 22);

      const headers = [["No", "Waktu Inspeksi", "Petugas", "Area / Lantai", "Status", "Deskripsi Pengamatan", "Foto"]];
      const data = rows.map((l, i) => [
        i + 1,
        new Date(l.checked_at).toLocaleString('id-ID'),
        l.security?.name || '-',
        `${l.area?.name} (${l.area?.floor})`,
        l.status,
        l.description,
        loadedPhotos[i] ? '' : '-',
      ]);

      autoTable(doc, {
        startY: 28,
        head: headers,
        body: data,
        theme: 'grid',
        styles: { fontSize: 8, valign: 'middle' },
        headStyles: { fillColor: [5, 150, 105] },
        columnStyles: {
          0: { cellWidth: 10 },
          1: { cellWidth: 32 },
          2: { cellWidth: 26 },
          3: { cellWidth: 44 },
          4: { cellWidth: 24 },
          5: { cellWidth: 95 },
          6: { cellWidth: 38, halign: 'center' },
        },
        didParseCell: (cellData) => {
          if (cellData.section === 'body' && cellData.column.index === 6) {
            const img = loadedPhotos[cellData.row.index];
            if (img) {
              cellData.row.height = Math.max(cellData.row.height, 26);
            }
          }
        },
        didDrawCell: (cellData) => {
          if (cellData.section === 'body' && cellData.column.index === 6) {
            const img = loadedPhotos[cellData.row.index];
            if (!img) return;
            const maxW = cellData.cell.width - 6; // ~32mm
            const maxH = cellData.cell.height - 4; // ~22mm
            const ratio = Math.min(maxW / img.width, maxH / img.height);
            const drawW = img.width * ratio;
            const drawH = img.height * ratio;
            const x = cellData.cell.x + (cellData.cell.width - drawW) / 2;
            const y = cellData.cell.y + (cellData.cell.height - drawH) / 2;
            doc.addImage(img.dataUrl, 'JPEG', x, y, drawW, drawH);
          }
        },
      });

      doc.save(`Laporan_Security_Book_${getWibDateString()}.pdf`);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 24
      }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem', fontWeight: 700, color: '#0f172a' }}>
            Rekap & Laporan
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Rekap Harian, Mingguan, dan Bulanan Kunjungan Tamu serta Patroli Keamanan
          </p>
        </div>

        {/* Export Buttons */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={activeTab === 'guests' ? exportGuestsExcel : exportSecurityExcel}
            className="btn btn-secondary btn-sm"
            style={{ color: '#059669', borderColor: '#a7f3d0', background: '#ecfdf5' }}
          >
            <FileSpreadsheet size={16} />
            <span>Export Excel (.xlsx)</span>
          </button>
          <button
            onClick={activeTab === 'guests' ? exportGuestsPDF : exportSecurityPDF}
            disabled={exportingPdf}
            className="btn btn-secondary btn-sm"
            style={{ color: '#dc2626', borderColor: '#fecaca', background: '#fef2f2', opacity: exportingPdf ? 0.7 : 1 }}
          >
            <FileText size={16} />
            <span>{exportingPdf ? 'Menyiapkan PDF...' : 'Export PDF (.pdf)'}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveTab('guests')}
          className={`btn ${activeTab === 'guests' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <Users size={16} />
          <span>Rekap Data Tamu</span>
        </button>
        <button
          onClick={() => setActiveTab('security')}
          className={`btn ${activeTab === 'security' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <ShieldCheck size={16} />
          <span>Rekap Security Book</span>
        </button>
      </div>

      {/* Filters Card */}
      <div className="glass-card" style={{ padding: '16px 20px', marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 12, alignItems: 'end' }}>
          <div>
            <label className="form-label">Filter Waktu</label>
            <CustomSelect
              value={period}
              onChange={(val) => {
                setPeriod(val);
                if (val === 'date' && !selectedDate) {
                  setSelectedDate(getWibDateString());
                }
              }}
              options={[
                { value: 'date', label: 'Pilih Tanggal' },
                { value: 'today', label: 'Hari Ini' },
                { value: 'this_week', label: 'Minggu Ini' },
                { value: 'this_month', label: 'Bulan Ini' },
                { value: 'custom', label: 'Pilih Rentang Tanggal' },
                { value: 'all', label: 'Semua Waktu' },
              ]}
            />
          </div>

          {period === 'date' && (
            <div>
              <label className="form-label">Tanggal</label>
              <input
                type="date"
                className="form-input"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
          )}

          {period === 'custom' && (
            <>
              <div>
                <label className="form-label">Dari Tanggal</label>
                <input
                  type="date"
                  className="form-input"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Sampai Tanggal</label>
                <input
                  type="date"
                  className="form-input"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}

          {activeTab === 'guests' ? (
            <div>
              <label className="form-label">Kategori Tamu</label>
              <CustomSelect
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(val)}
                controlStyle={{
                  fontWeight: 600,
                  color: categoryFilter === 'magang' ? '#7e22ce' : (categoryFilter === 'vendor' ? '#a16207' : (categoryFilter === 'tamu' ? '#047857' : '#0f172a')),
                  background: categoryFilter === 'magang' ? '#faf5ff' : (categoryFilter === 'vendor' ? '#fefce8' : (categoryFilter === 'tamu' ? '#f0fdf4' : '#ffffff')),
                }}
                options={[
                  { value: 'all', label: 'Semua Kategori' },
                  { value: 'tamu', label: 'Tamu Umum' },
                  { value: 'magang', label: 'Anak Magang / PKL' },
                  { value: 'vendor', label: 'Vendor / Kontraktor' },
                ]}
              />
            </div>
          ) : (
            <div>
              <label className="form-label">Petugas Security</label>
              <CustomSelect
                value={officerFilter}
                onChange={(val) => setOfficerFilter(val)}
                options={[
                  { value: 'all', label: 'Semua Security' },
                  ...officerOptions.map((name) => ({ value: name, label: name })),
                ]}
              />
            </div>
          )}

          <div>
            <label className="form-label">Status</label>
            <CustomSelect
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={
                activeTab === 'guests'
                  ? [
                      { value: 'all', label: 'Semua Status' },
                      { value: 'Menunggu Verifikasi', label: 'Menunggu Verifikasi' },
                      { value: 'Terverifikasi', label: 'Terverifikasi' },
                      { value: 'Sedang Berkunjung', label: 'Sedang Berkunjung' },
                      { value: 'Sudah Keluar', label: 'Sudah Keluar' },
                    ]
                  : [
                      { value: 'all', label: 'Semua Status' },
                      { value: 'Aman', label: 'Aman' },
                      { value: 'Perlu Perhatian', label: 'Perlu Perhatian' },
                      { value: 'Insiden', label: 'Insiden' },
                    ]
              }
            />
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="glass-card" style={{ padding: '60px 24px', textAlign: 'center', margin: '20px 0' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: '50%', background: '#ecfdf5', color: '#059669', marginBottom: 14 }}>
            <RefreshCw size={22} className="spin" />
          </div>
          <h4 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1e293b', marginBottom: 6 }}>
            Memuat Rekapitulasi Laporan...
          </h4>
          <p style={{ color: '#64748b', fontSize: '0.875rem', margin: 0 }}>
            Mengambil data rekap {activeTab === 'guests' ? 'kunjungan tamu' : 'patroli security'} dari cloud database
          </p>
        </div>
      )}

      {/* Error State */}
      {errorMessage && !loading && (
        <div style={{
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: 'var(--radius-md)',
          padding: '20px 24px',
          marginBottom: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <AlertTriangle size={24} style={{ color: '#dc2626', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 600, color: '#991b1b', fontSize: '0.9375rem' }}>
                Gagal Memuat Data Laporan
              </div>
              <div style={{ fontSize: '0.8125rem', color: '#b91c1c', marginTop: 2 }}>
                {errorMessage}
              </div>
            </div>
          </div>
          <button
            onClick={fetchReports}
            className="btn btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: '0.875rem',
              borderColor: '#fca5a5',
              color: '#991b1b',
              background: '#ffffff'
            }}
          >
            <RefreshCw size={14} />
            <span>Coba Muat Ulang</span>
          </button>
        </div>
      )}

      {/* TAB 1: REKAP TAMU */}
      {activeTab === 'guests' && !loading && !errorMessage && guestReport && (
        <div>
          {/* Summary KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Total Kunjungan</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#2563eb' }}>{guestReport.summary?.total_visits || 0}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>Pada periode terpilih</div>
            </div>

            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Anak Magang / PKL</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#7e22ce' }}>{guestReport.summary?.total_magang || 0}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>Siswa / Mahasiswa PKL</div>
            </div>

            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Tamu Umum</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#047857' }}>{guestReport.summary?.total_tamu || 0}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>Dinas, instansi & mitra kerja</div>
            </div>

            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Tamu Vendor</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#d97706' }}>{guestReport.summary?.total_vendor || 0}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>Kontraktor & pekerjaan teknis</div>
            </div>

            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Aktif di Gedung</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#059669' }}>{guestReport.summary?.currently_in || 0}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>Sedang berkunjung aktif</div>
            </div>

          </div>

          {/* Jam Kunjungan Paling Ramai Chart */}
          <div className="glass-card" style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Clock size={18} style={{ color: '#059669' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a' }}>
                Jam Kunjungan Paling Ramai (Histogram Kedatangan Tamu & Magang)
              </h3>
            </div>
            <div style={{ width: '100%', height: 230 }}>
              <ResponsiveContainer>
                <BarChart data={guestReport.peak_hours || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="hour" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: '#ffffff', borderColor: '#e2e8f0', borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }} />
                  <Bar dataKey="count" name="Jumlah Kedatangan" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Data Table */}
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Waktu Daftar</th>
                  <th>Waktu Check-Out</th>
                  <th>Kategori</th>
                  <th>Nama Pengunjung</th>
                  <th>Instansi / Kampus</th>
                  <th>No. Kartu</th>
                  <th>Bertemu / Divisi</th>
                  <th>Lantai</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {guestReport.data && guestReport.data.length > 0 ? (
                  guestReport.data.map((g, idx) => {
                    const checkoutSource = g.check_out_at || (g.status === 'Sudah Keluar' ? g.updated_at : null);
                    return (
                    <tr key={g.id}>
                      <td>{idx + 1}</td>
                      <td style={{ fontSize: '0.8125rem' }}>{formatWibDateTime(g.submitted_at)}</td>
                      <td style={{ fontSize: '0.8125rem', color: checkoutSource ? '#0f172a' : '#94a3b8' }}>
                        {checkoutSource ? formatWibDateTime(checkoutSource) : '-'}
                      </td>
                      <td>
                        {g.category === 'magang' ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 7px',
                            borderRadius: 5,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            background: '#f3e8ff',
                            color: '#7e22ce',
                            border: '1px solid #d8b4fe'
                          }}>
                            <GraduationCap size={12} />
                            <span>Magang</span>
                          </span>
                        ) : g.category === 'vendor' ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 7px',
                            borderRadius: 5,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            background: '#fefce8',
                            color: '#b45309',
                            border: '1px solid #fde68a'
                          }}>
                            <span>Vendor</span>
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 7px',
                            borderRadius: 5,
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            background: '#f0fdf4',
                            color: '#047857',
                            border: '1px solid #a7f3d0'
                          }}>
                            <span>Tamu</span>
                          </span>
                        )}
                      </td>
                      <td style={{ fontWeight: 600 }}>{g.name}</td>
                      <td>{g.institution}</td>
                      <td>
                        {g.card_number ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 6px',
                            background: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            borderRadius: 4,
                            color: '#1d4ed8',
                            fontWeight: 700,
                            fontSize: '0.75rem',
                            fontFamily: 'monospace'
                          }}>
                            <CreditCard size={11} />
                            <span>{g.card_number}</span>
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>-</span>
                        )}
                      </td>
                      <td>{g.meeting_with} ({g.destination_division})</td>
                      <td>{g.destination_floor}</td>
                      <td>
                        <StatusBadge status={g.status} />
                        {g.status === 'Sudah Keluar' && (g.check_out_at || g.updated_at) && (
                          <div style={{ fontSize: '0.6875rem', color: '#64748b', marginTop: 3, fontWeight: 600 }}>
                            Keluar: {formatWibDateTime(g.check_out_at || g.updated_at)}
                          </div>
                        )}
                        {g.status === 'Sedang Berkunjung' && g.check_in_at && (
                          <div style={{ fontSize: '0.6875rem', color: '#0284c7', marginTop: 3, fontWeight: 500 }}>
                            Masuk: {formatWibDateTime(g.check_in_at)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
                ) : (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b' }}>
                      <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                        Belum Ada Data Kunjungan
                      </div>
                      <div style={{ fontSize: '0.8125rem' }}>
                        Tidak ditemukan registrasi kunjungan tamu atau magang untuk periode & filter yang dipilih.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: REKAP SECURITY */}
      {activeTab === 'security' && !loading && !errorMessage && securityReport && (
        <div>
          {/* Summary KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Total Pengecekan</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#2563eb' }}>{securityReport.summary?.total_checks || 0}</div>
            </div>

            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Kondisi Aman</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#059669' }}>{securityReport.summary?.status_aman || 0}</div>
            </div>

            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Perlu Perhatian</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#d97706' }}>{securityReport.summary?.status_perlu_perhatian || 0}</div>
            </div>

            <div className="glass-card" style={{ padding: 18 }}>
              <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Insiden Tercatat</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#dc2626' }}>{securityReport.summary?.status_insiden || 0}</div>
            </div>
          </div>

          {/* Area Belum Diperiksa Alert */}
          {securityReport.uninspected_areas?.length > 0 && (
            <div style={{
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 'var(--radius-md)',
              padding: '14px 18px',
              marginBottom: 20,
              display: 'flex',
              alignItems: 'center',
              gap: 12
            }}>
              <AlertTriangle size={20} style={{ color: '#d97706', flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600, color: '#b45309', fontSize: '0.875rem' }}>
                  {securityReport.uninspected_areas.length} Area Belum Diperiksa pada Periode Ini:
                </div>
                <div style={{ fontSize: '0.8125rem', color: '#475569', marginTop: 2 }}>
                  {securityReport.uninspected_areas.map(a => `${a.name} (${a.floor})`).join(', ')}
                </div>
              </div>
            </div>
          )}

          {/* Security Table */}
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Waktu</th>
                  <th>Petugas Security</th>
                  <th>Area / Lantai</th>
                  <th>Status</th>
                  <th>Deskripsi</th>
                  <th>Foto</th>
                </tr>
              </thead>
              <tbody>
                {securityReport.data && securityReport.data.length > 0 ? (
                  securityReport.data.map((l, idx) => (
                    <tr key={l.id}>
                      <td>{idx + 1}</td>
                      <td style={{ fontSize: '0.8125rem' }}>{new Date(l.checked_at).toLocaleString('id-ID')}</td>
                      <td>{l.security?.name}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{l.area?.name}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          <span style={{ fontSize: '0.6875rem', color: '#1e40af', background: '#eff6ff', padding: '1px 6px', borderRadius: 4, fontWeight: 600 }}>
                            {l.area?.building?.name || 'Graha Nusa Tiga'}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{l.area?.floor}</span>
                        </div>
                      </td>
                      <td><StatusBadge status={l.status} /></td>
                      <td style={{ maxWidth: 280 }}>{l.description}</td>
                      <td>
                        {l.photo_url ? (
                          <button
                            onClick={() => setPhotoModal({ isOpen: true, src: l.photo_url, title: `Patroli: ${l.area?.name}` })}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                          >
                            <Eye size={12} />
                          </button>
                        ) : '-'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b' }}>
                      <div style={{ fontSize: '0.9375rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                        Belum Ada Catatan Patroli
                      </div>
                      <div style={{ fontSize: '0.8125rem' }}>
                        Tidak ditemukan riwayat patroli pemeriksaan keamanan untuk periode & filter yang dipilih.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Image Modal */}
      <ImageModal
        isOpen={photoModal.isOpen}
        onClose={() => setPhotoModal({ isOpen: false, src: '', title: '' })}
        src={photoModal.src}
        title={photoModal.title}
      />
    </div>
  );
};

export default ReportsPage;
