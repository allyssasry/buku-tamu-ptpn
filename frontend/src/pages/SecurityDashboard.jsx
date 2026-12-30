import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/client';
import { useAutoRefresh, notifyLiveDataChange } from '../hooks/useAutoRefresh';
import { readFastCache, writeFastCache, removeFastCache } from '../utils/fastCache';
import StatusBadge from '../components/StatusBadge';
import ImageModal from '../components/ImageModal';
import VendorItemsSelect from '../components/VendorItemsSelect';
import DashboardPeriodFilter, { parseDashboardFilter } from '../components/DashboardPeriodFilter';
import DashboardDrilldownModal from '../components/DashboardDrilldownModal';
import CustomSelect from '../components/CustomSelect';
import { loadGuestDocumentForPreview } from '../utils/documentHelper';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LabelList,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  Users,
  ShieldCheck,
  Clock,
  ArrowRight,
  CheckCircle,
  CheckCircle2,
  PlusCircle,
  LogOut,
  CreditCard,
  GraduationCap,
  FileText,
  Building2,
  Wrench,
  Package,
  Calendar,
  TrendingUp,
  PieChart as PieChartIcon,
  X
} from 'lucide-react';

const SecurityDashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(() => readFastCache('dashboard'));
  const [loading, setLoading] = useState(() => !readFastCache('dashboard'));
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [photoTitle, setPhotoTitle] = useState('');
  const [docModalMeta, setDocModalMeta] = useState({
    isPdf: undefined,
    externalUrl: '',
    downloadName: '',
    revokeOnClose: false,
  });
  const [docLoading, setDocLoading] = useState(false);

  const handleCloseMediaModal = () => {
    if (docModalMeta.revokeOnClose && selectedPhoto?.startsWith('blob:')) {
      URL.revokeObjectURL(selectedPhoto);
    }
    setSelectedPhoto(null);
    setPhotoTitle('');
    setDocModalMeta({ isPdf: undefined, externalUrl: '', downloadName: '', revokeOnClose: false });
  };

  const handleOpenWorkOrderDoc = async (guest) => {
    if (!guest) return;
    setDocLoading(true);
    try {
      const doc = await loadGuestDocumentForPreview(guest);
      if (doc?.src) {
        setDocModalMeta({
          isPdf: doc.isPdf,
          externalUrl: doc.externalUrl,
          downloadName: doc.downloadName,
          revokeOnClose: doc.revokeOnClose,
        });
        setPhotoTitle(doc.title);
        setSelectedPhoto(doc.src);
      }
    } finally {
      setDocLoading(false);
    }
  };

  // Quick verify modal state
  const [verifyingGuest, setVerifyingGuest] = useState(null);
  const [depositChecked, setDepositChecked] = useState(true);
  const [depositIdentityType, setDepositIdentityType] = useState('KTP');
  const [depositIdentityNumber, setDepositIdentityNumber] = useState('');
  const [depositNotes, setDepositNotes] = useState('Disimpan di loker security.');
  const [verifyGuestNotes, setVerifyGuestNotes] = useState('');
  const [destinationFloor, setDestinationFloor] = useState('Lantai 11');
  const [verifyCardNumber, setVerifyCardNumber] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Visual filter states matching Security Dashboard layout
  const [periodFilter, setPeriodFilter] = useState('month'); // 'today' | 'week' | 'month' | 'all' | 'custom:YYYY-MM'
  const [trendMode, setTrendMode] = useState('daily'); // 'daily' | 'weekly' | 'monthly'

  // Interactive Drilldown Modal state (so every card, bar, slice, and tile shows exact matching records)
  const [drilldownModal, setDrilldownModal] = useState({
    isOpen: false,
    loading: false,
    type: '',
    title: '',
    subtitle: '',
    category: '',
    linkTo: '',
    items: [],
    searchQuery: '',
  });

  // Quick checkout modal state
  const [checkingOutGuest, setCheckingOutGuest] = useState(null);
  const [checkoutItemsBroughtOut, setCheckoutItemsBroughtOut] = useState('');

  const fetchDashboard = async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setLoading(true);
        setErrorMessage('');
      }
      const res = await api.get('/dashboard', {
        params: { _ts: Date.now() },
        timeout: 45000,
      });
      setData(res.data);
      writeFastCache('dashboard', res.data);
    } catch (err) {
      console.error("Gagal mengambil data dashboard security:", err);
      if (!silent) {
        setErrorMessage(
          err.code === 'ECONNABORTED'
            ? 'Koneksi ke server dashboard melebihi batas waktu (timeout). Silakan klik Coba Lagi.'
            : (err.response?.data?.message || 'Gagal memuat data dashboard security dari server.')
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchDashboard({ silent: Boolean(readFastCache('dashboard')) });
  }, []);

  useAutoRefresh(
    () => fetchDashboard({ silent: true }),
    {
      intervalMs: 2500,
      enabled: !verifyingGuest && !checkingOutGuest && !selectedPhoto && !drilldownModal.isOpen,
    }
  );

  const handleOpenDrilldown = async (type, extraParams = {}) => {
    setDrilldownModal({
      isOpen: true,
      loading: true,
      type,
      title: 'Memuat Rincian Data...',
      subtitle: 'Mengambil data terbaru dari server...',
      category: '',
      linkTo: '',
      items: [],
      searchQuery: '',
    });

    try {
      const res = await api.get('/dashboard/drilldown', {
        params: { type, ...extraParams },
        timeout: 30000,
      });
      setDrilldownModal({
        isOpen: true,
        loading: false,
        type: res.data.type,
        title: res.data.title,
        subtitle: res.data.subtitle,
        category: res.data.category,
        linkTo: res.data.link_to || res.data.linkTo || '',
        items: res.data.items || [],
        searchQuery: '',
      });
    } catch (err) {
      setDrilldownModal((prev) => ({
        ...prev,
        loading: false,
        title: 'Gagal Memuat Data',
        subtitle: err.response?.data?.message || 'Terjadi kendala saat mengambil rincian data.',
      }));
    }
  };

  const handleOpenVerifyModal = (guest) => {
    setVerifyingGuest(guest);
    setDepositChecked(true);
    const isMagang = guest.category === 'magang';
    setDepositIdentityType(guest.identity_type || (isMagang ? 'ID Card' : 'KTP'));
    setDepositIdentityNumber(guest.identity_number && guest.identity_number !== '-' ? guest.identity_number : '');
    setDepositNotes('Disimpan di loker security.');
    setVerifyGuestNotes(guest.notes || '');
    const rawFloor = String(guest.destination_floor || '').trim();
    const defaultFloor =
      rawFloor && rawFloor !== '-' && rawFloor !== 'Belum Ditentukan' && rawFloor !== 'Lantai Penempatan'
        ? rawFloor
        : 'Lantai 11';
    setDestinationFloor(defaultFloor);
    setVerifyCardNumber(guest.card_number || '');
  };

  const submitVerify = async () => {
    if (!verifyingGuest) return;
    if (!String(verifyCardNumber || '').trim()) {
      alert('Silakan masukkan nomor kartu akses fisik yang akan diberikan kepada tamu.');
      return;
    }
    setActionLoading(true);
    const targetGuest = verifyingGuest;
    const assignedFloor = destinationFloor || undefined;
    const assignedCard = String(verifyCardNumber).trim();
    try {
      await api.post(`/guests/${targetGuest.id}/verify`, {
        status: 'Sedang Berkunjung',
        deposit_id: depositChecked,
        identity_type: depositIdentityType || undefined,
        notes: verifyGuestNotes || undefined,
        destination_floor: assignedFloor,
        card_number: assignedCard,
      });
      setData((prev) => {
        if (!prev?.recent_guests) return prev;
        const nextStatusCounts = { ...(prev.guest_stats?.by_status || {}) };
        if (targetGuest.status === 'Menunggu Verifikasi') {
          nextStatusCounts['Menunggu Verifikasi'] = Math.max(0, (nextStatusCounts['Menunggu Verifikasi'] || 1) - 1);
          nextStatusCounts['Sedang Berkunjung'] = (nextStatusCounts['Sedang Berkunjung'] || 0) + 1;
        }
        return {
          ...prev,
          guest_stats: {
            ...prev.guest_stats,
            currently_in: (prev.guest_stats?.currently_in || 0) + (targetGuest.status === 'Sedang Berkunjung' ? 0 : 1),
            by_status: nextStatusCounts,
          },
          recent_guests: prev.recent_guests.map((g) =>
            g.id === targetGuest.id
              ? {
                  ...g,
                  status: 'Sedang Berkunjung',
                  destination_floor: assignedFloor || g.destination_floor,
                  card_number: assignedCard,
                }
              : g
          ),
        };
      });
      removeFastCache('dashboard');
      removeFastCache('guests_default_p1');
      removeFastCache('active_cards');
      setVerifyingGuest(null);
      fetchDashboard({ silent: true });
      notifyLiveDataChange('guests');
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memverifikasi tamu.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenCheckoutModal = (guest) => {
    setCheckingOutGuest(guest);
    setCheckoutItemsBroughtOut(guest.items_brought_out || '');
  };

  const submitCheckout = async () => {
    if (!checkingOutGuest) return;
    if (checkingOutGuest.category === 'vendor' && !String(checkoutItemsBroughtOut || '').trim()) {
      alert('Untuk tamu vendor, form barang bawaan keluar wajib diisi agar perbandingan barang masuk dan keluar tercatat.');
      return;
    }
    setActionLoading(true);
    const targetGuest = checkingOutGuest;
    try {
      await api.post(`/guests/${targetGuest.id}/checkout`, {
        items_brought_out: checkoutItemsBroughtOut || undefined,
      });
      setData((prev) => {
        if (!prev?.recent_guests) return prev;
        const nextStatusCounts = { ...(prev.guest_stats?.by_status || {}) };
        if (targetGuest.status === 'Sedang Berkunjung') {
          nextStatusCounts['Sedang Berkunjung'] = Math.max(0, (nextStatusCounts['Sedang Berkunjung'] || 1) - 1);
          nextStatusCounts['Sudah Keluar'] = (nextStatusCounts['Sudah Keluar'] || 0) + 1;
        }
        return {
          ...prev,
          guest_stats: {
            ...prev.guest_stats,
            currently_in: Math.max(0, (prev.guest_stats?.currently_in || 1) - 1),
            by_status: nextStatusCounts,
          },
          recent_guests: prev.recent_guests.map((g) =>
            g.id === targetGuest.id
              ? {
                  ...g,
                  status: 'Sudah Keluar',
                  items_brought_out: checkoutItemsBroughtOut || g.items_brought_out,
                }
              : g
          ),
        };
      });
      removeFastCache('dashboard');
      removeFastCache('guests_default_p1');
      removeFastCache('active_cards');
      setCheckingOutGuest(null);
      fetchDashboard({ silent: true });
      notifyLiveDataChange('guests');
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memproses check-out tamu.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
        Memuat Dashboard Security...
      </div>
    );
  }

  if (!loading && (!data || errorMessage)) {
    return (
      <div style={{ padding: '60px 20px', textAlign: 'center' }}>
        <div style={{
          maxWidth: 480,
          margin: '0 auto',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: 12,
          padding: 24,
        }}>
          <div style={{ color: '#dc2626', fontWeight: 700, fontSize: '1.0625rem', marginBottom: 8 }}>
            Gagal Memuat Dashboard Security
          </div>
          <p style={{ color: '#7f1d1d', fontSize: '0.875rem', marginBottom: 18, lineHeight: 1.5 }}>
            {errorMessage || 'Tidak dapat terhubung ke server untuk memuat metrik security.'}
          </p>
          <button className="btn btn-primary" onClick={fetchDashboard} style={{ margin: '0 auto' }}>
            Coba Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  const { guest_stats, security_stats, recent_guests } = data || {};
  const statusMap = guest_stats?.by_status || {};
  const waitingCount = Number(statusMap['Menunggu Verifikasi'] || 0);
  const availableMonths = guest_stats?.available_months || [];
  const periodSummary = guest_stats?.period_summaries?.[periodFilter] || guest_stats?.period_summary;
  const periodStatusMap = periodSummary?.by_status || statusMap;
  const visitingCount = Number(periodStatusMap['Sedang Berkunjung'] || 0);
  const periodWaitingCount = Number(periodStatusMap['Menunggu Verifikasi'] || 0);
  const checkedOutCount = Number(periodStatusMap['Sudah Keluar'] || 0);

  const periodLabels = {
    today: 'Hari Ini',
    week: 'Minggu Ini',
    month: 'Bulan Ini',
    all: 'Semua Waktu',
  };
  const activePeriodLabel =
    periodSummary?.label ||
    (periodFilter.startsWith('custom:')
      ? (availableMonths.find((m) => `custom:${m.value}` === periodFilter)?.label || periodFilter.slice(7))
      : periodLabels[periodFilter] || 'Bulan Ini');

  // 1. Donut Chart data (Distribusi Tamu - instant lookup from periodSummary)
  const catTamu = Number(periodSummary?.tamu ?? guest_stats?.by_category?.tamu ?? 0);
  const catMagang = Number(periodSummary?.magang ?? guest_stats?.by_category?.magang ?? 0);
  const catVendor = Number(periodSummary?.vendor ?? guest_stats?.by_category?.vendor ?? 0);
  const catTotal = catTamu + catMagang + catVendor;

  const pieSlices = [
    { key: 'tamu', name: 'Tamu Umum', value: catTamu, color: '#047857' },
    { key: 'magang', name: 'Tamu Magang', value: catMagang, color: '#6ee7b7' },
    { key: 'vendor', name: 'Tamu Vendor', value: catVendor, color: '#a7f3d0' },
  ];
  const hasPieData = catTotal > 0;
  const chartPieData = hasPieData ? pieSlices.filter((s) => s.value > 0) : [{ key: 'empty', name: 'Kosong', value: 1, color: '#e2e8f0' }];

  // 2. Operational Status Horizontal Bars (all counts strictly match the active period!)
  const activePeriodQuery = parseDashboardFilter(periodFilter);
  const securityStatusBars = [
    {
      name: 'Sedang Berkunjung',
      count: visitingCount,
      onClick: () => handleOpenDrilldown('guest_filter', { ...activePeriodQuery, status: 'Sedang Berkunjung' }),
    },
    {
      name: 'Menunggu Verifikasi',
      count: periodWaitingCount,
      onClick: () => handleOpenDrilldown('guest_filter', { ...activePeriodQuery, status: 'Menunggu Verifikasi' }),
    },
    {
      name: 'Sudah Keluar',
      count: checkedOutCount,
      onClick: () => handleOpenDrilldown('guest_filter', { ...activePeriodQuery, status: 'Sudah Keluar' }),
    },
    {
      name: 'Tamu Vendor Aktif',
      count: Number(periodSummary?.vendor_active ?? guest_stats?.vendor_currently_in ?? 0),
      onClick: () => handleOpenDrilldown('guest_filter', { ...activePeriodQuery, category: 'vendor', status: 'Sedang Berkunjung' }),
    },
    {
      name: 'Anak Magang Aktif',
      count: Number(periodSummary?.magang_active ?? guest_stats?.magang_currently_in ?? 0),
      onClick: () => handleOpenDrilldown('guest_filter', { ...activePeriodQuery, category: 'magang', status: 'Sedang Berkunjung' }),
    },
  ];
  const maxStatusBarCount = Math.max(1, ...securityStatusBars.map((s) => s.count));

  // 3. Floor Bar Chart data (reflects selected month / all time including Belum Ditentukan)
  const floorBars = (periodSummary?.by_floor || guest_stats?.by_floor || [])
    .filter((f) => f.floor && f.floor !== '-')
    .slice(0, 4)
    .map((f) => ({
      rawFloor: f.floor,
      name: (f.floor === 'Belum Ditentukan' || f.floor === 'Lantai Penempatan') ? 'Menunggu Lt.' : f.floor,
      count: Number(f.count || 0),
    }));

  // 4. Trend AreaChart data
  const trendSeries =
    trendMode === 'weekly'
      ? (guest_stats?.weekly_trend || [])
      : trendMode === 'monthly'
      ? (guest_stats?.monthly_trend || [])
      : (guest_stats?.trend || []);

  const kpiCards = [
    {
      title: periodFilter === 'all'
        ? 'Semua Kunjungan Tamu'
        : periodFilter === 'today'
        ? 'Tamu Hari Ini'
        : periodFilter === 'week'
        ? 'Tamu Minggu Ini'
        : periodFilter.startsWith('custom:')
        ? `Tamu ${availableMonths.find((m) => `custom:${m.value}` === periodFilter)?.short_label || ''}`
        : 'Tamu Bulan Ini',
      value: (periodSummary?.total ?? guest_stats?.today ?? 0).toLocaleString('id-ID'),
      sub: `Bulan ini: ${guest_stats?.this_month || 0} • Semua: ${guest_stats?.total_all || 0}`,
      icon: Users,
      accent: '#047857',
      bg: '#ecfdf5',
      onClick: () => handleOpenDrilldown('period_guests', activePeriodQuery),
    },
    {
      title: 'Antrean Verifikasi',
      value: waitingCount,
      sub: `Bulan ini: ${guest_stats?.period_summaries?.month?.by_status?.['Menunggu Verifikasi'] || 0} • Semua antrean: ${waitingCount}`,
      icon: Clock,
      accent: '#059669',
      bg: '#ecfdf5',
      onClick: () => handleOpenDrilldown('waiting_guests'),
    },
    {
      title: 'Sedang di Gedung',
      value: guest_stats?.currently_in || 0,
      sub: `${guest_stats?.vendor_currently_in || 0} vendor • ${guest_stats?.magang_currently_in || 0} magang aktif`,
      icon: Building2,
      accent: '#047857',
      bg: '#ecfdf5',
      onClick: () => handleOpenDrilldown('currently_in'),
    },
    {
      title: 'Patroli Area Hari Ini',
      value: security_stats?.checks_today || 0,
      sub:
        Number(security_stats?.checks_today || 0) > Number(security_stats?.checked_areas_count || 0)
          ? `${security_stats?.checked_areas_count || 0} dari ${security_stats?.total_areas || 0} area unik (${security_stats?.checks_today || 0}x pengecekan)`
          : `${security_stats?.checked_areas_count || 0} dari ${security_stats?.total_areas || 0} area dicek`,
      icon: ShieldCheck,
      accent: '#059669',
      bg: '#ecfdf5',
      onClick: () => handleOpenDrilldown('checks_today'),
    },
  ];

  return (
    <div>
      {/* Top Header Row */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 22
      }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem', fontWeight: 700, color: '#0f172a' }}>
            Dashboard Security
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Pantau kunjungan tamu dan patroli area gedung secara real-time.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <DashboardPeriodFilter
            value={periodFilter}
            onChange={setPeriodFilter}
            thisMonthCount={guest_stats?.this_month || 0}
            allTimeCount={guest_stats?.total_all || 0}
            availableMonths={availableMonths}
          />

          <Link to="/security-book" className="btn btn-primary btn-sm" style={{ padding: '9px 14px' }}>
            <PlusCircle size={15} />
            <span>Patroli Baru</span>
          </Link>
        </div>
      </div>

      {/* ROW 1: 4 KPI Stat Cards with subtle emerald wave */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
        gap: 16,
        marginBottom: 20
      }}>
        {kpiCards.map((card) => {
          const IconComp = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={card.onClick}
              className="glass-card"
              style={{
                padding: '18px 20px',
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 14,
                textAlign: 'left',
                cursor: 'pointer',
                width: '100%',
              }}
            >
              <div style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: card.bg,
                color: card.accent,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                <IconComp size={22} />
              </div>

              <div style={{ minWidth: 0, flex: 1, position: 'relative', zIndex: 1 }}>
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155', lineHeight: 1.3 }}>
                  {card.title}
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2, marginTop: 4 }}>
                  {card.value}
                </div>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#047857', marginTop: 4 }}>
                  {card.sub}
                </div>
              </div>

              {/* Subtle decorative emerald wave */}
              <svg
                viewBox="0 0 180 48"
                preserveAspectRatio="none"
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  width: '70%',
                  height: 36,
                  opacity: 0.45,
                  pointerEvents: 'none',
                }}
              >
                <path
                  d="M0,40 C35,34 60,18 95,24 C130,30 155,8 180,14 L180,48 L0,48 Z"
                  fill="#d1fae5"
                />
              </svg>
            </button>
          );
        })}
      </div>

      {/* ROW 2: Distribusi Tamu | Tamu per Divisi | Tamu per Lantai */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
        gap: 18,
        marginBottom: 20
      }}>
        {/* Card 1: Distribusi Tamu Donut Chart */}
        <div className="glass-card" style={{ padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <PieChartIcon size={18} style={{ color: '#047857' }} />
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
                Distribusi Tamu
              </h2>
            </div>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>
              {activePeriodLabel}
            </span>
          </div>

          <div className="responsive-pie-wrap" style={{ minHeight: 200 }}>
            <div className="responsive-pie-chart" style={{ height: 190, position: 'relative' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={chartPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={hasPieData ? 3 : 0}
                    dataKey="value"
                    stroke="none"
                    style={{ cursor: hasPieData ? 'pointer' : 'default' }}
                    onClick={(entry) => {
                      if (hasPieData && entry?.key && entry.key !== 'empty') {
                        handleOpenDrilldown('guest_filter', {
                          ...activePeriodQuery,
                          category: entry.key,
                        });
                      }
                    }}
                  >
                    {chartPieData.map((entry, idx) => (
                      <Cell key={`slice-${idx}`} fill={entry.color} />
                    ))}
                  </Pie>
                  {hasPieData && <Tooltip formatter={(val, name) => [`${val} tamu`, name]} />}
                </PieChart>
              </ResponsiveContainer>
              <div style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}>
                <span style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.1 }}>
                  {catTotal}
                </span>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Total</span>
              </div>
            </div>

            <div className="responsive-pie-legend" style={{ gap: 10 }}>
              {pieSlices.map((slice) => {
                const pct = catTotal > 0 ? ((slice.value / catTotal) * 100).toFixed(1).replace('.', ',') : '0,0';
                return (
                  <button
                    key={slice.name}
                    type="button"
                    onClick={() =>
                      handleOpenDrilldown('guest_filter', {
                        ...activePeriodQuery,
                        category: slice.key,
                      })
                    }
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: '0.8125rem',
                      border: 'none',
                      background: 'transparent',
                      padding: '2px 0',
                      cursor: 'pointer',
                      width: '100%',
                    }}
                    title={`Lihat daftar ${slice.name}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: slice.color, flexShrink: 0 }} />
                      <span style={{ color: '#334155', fontWeight: 500 }}>{slice.name}</span>
                    </div>
                    <span style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                      {pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Card 2: Status Operasional Tamu (5 Horizontal Bars) */}
        <div className="glass-card" style={{ padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={18} style={{ color: '#047857' }} />
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
                Status Kunjungan
              </h2>
            </div>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>
              {activePeriodLabel}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {securityStatusBars.map((item, idx) => {
              const widthPct = item.count > 0 ? Math.max(8, Math.round((item.count / maxStatusBarCount) * 100)) : 0;
              const barColor = idx === 0 ? '#047857' : (idx === 1 ? '#6ee7b7' : '#a7f3d0');
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={item.onClick}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        color: '#334155',
                        lineHeight: 1.25,
                      }}
                    >
                      {item.name}
                    </span>
                    <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0f172a', flexShrink: 0 }}>
                      {item.count}
                    </span>
                  </div>
                  <div style={{ height: 8, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden', width: '100%' }}>
                    <div style={{ width: `${widthPct}%`, height: '100%', background: barColor, borderRadius: 999, transition: 'width 0.3s ease' }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card 3: Tamu per Lantai (Vertical Bar Chart with value labels) */}
        <div className="glass-card" style={{ padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={18} style={{ color: '#047857' }} />
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
                Tamu per Lantai
              </h2>
            </div>
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{activePeriodLabel}</span>
          </div>

          {floorBars.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.8125rem' }}>
              Belum ada data kunjungan per lantai.
            </div>
          ) : (
            <div style={{ width: '100%', height: 205 }}>
              <ResponsiveContainer>
                <BarChart data={floorBars} margin={{ top: 22, right: 10, left: -6, bottom: 4 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeOpacity={0.9} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} axisLine={{ stroke: '#e2e8f0' }} tickLine={{ stroke: '#cbd5e1' }} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} axisLine={{ stroke: '#e2e8f0' }} tickLine={{ stroke: '#cbd5e1' }} width={30} domain={[0, (dataMax) => Math.max(4, Math.ceil(dataMax * 1.25))]} />
                  <Tooltip
                    formatter={(val) => [`${val} tamu`, 'Jumlah']}
                    contentStyle={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 8,
                      padding: '6px 10px',
                      fontSize: 12,
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={52}
                    style={{ cursor: 'pointer' }}
                    onClick={(entry) => {
                      if (entry?.rawFloor) {
                        handleOpenDrilldown('floor', { floor: entry.rawFloor, ...activePeriodQuery });
                      }
                    }}
                  >
                    {floorBars.map((entry, idx) => (
                      <Cell key={`bar-${entry.name}`} fill={idx === 0 ? '#047857' : (idx === 1 ? '#6ee7b7' : '#a7f3d0')} />
                    ))}
                    <LabelList dataKey="count" position="top" style={{ fill: '#0f172a', fontSize: 12, fontWeight: 700 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* ROW 3: Buku Security | Tren Kunjungan | Aktivitas Terbaru */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
        gap: 18,
        alignItems: 'stretch'
      }}>
        {/* Card 1: Buku Security (3 status tiles + patrol progress) */}
        <div className="glass-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={18} style={{ color: '#047857' }} />
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
                Buku Security
              </h2>
            </div>
            <Link to="/security-book" style={{ fontSize: '0.75rem', fontWeight: 600, color: '#047857', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span>Buka Buku Patroli</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, flex: 1, alignItems: 'stretch' }}>
            <button
              type="button"
              onClick={() => handleOpenDrilldown('checked_areas')}
              style={{
                background: '#ecfdf5',
                border: '1px solid #bbf7d0',
                borderRadius: 10,
                padding: '14px 8px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#047857', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CheckCircle2 size={16} />
              </div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#065f46', lineHeight: 1.2 }}>
                Sudah Diperiksa
              </div>
              <div style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.1 }}>
                {security_stats?.checked_areas_count || 0}
              </div>
              <div style={{ fontSize: '0.6875rem', color: '#047857', fontWeight: 600 }}>
                Area hari ini
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleOpenDrilldown('active_sessions')}
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: 10,
                padding: '14px 8px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={16} />
              </div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#92400e', lineHeight: 1.2 }}>
                Sedang Berjalan
              </div>
              <div style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.1 }}>
                {security_stats?.active_sessions_count || 0}
              </div>
              <div style={{ fontSize: '0.6875rem', color: '#b45309', fontWeight: 600 }}>
                Sesi patroli aktif
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleOpenDrilldown('unchecked_areas')}
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: '14px 8px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#e2e8f0', color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={16} />
              </div>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', lineHeight: 1.2 }}>
                Belum Diperiksa
              </div>
              <div style={{ fontSize: '1.375rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.1 }}>
                {security_stats?.unchecked_areas_count || 0}
              </div>
              <div style={{ fontSize: '0.6875rem', color: '#64748b', fontWeight: 600 }}>
                Sisa area
              </div>
            </button>
          </div>

          <div style={{ paddingTop: 2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', marginBottom: 6 }}>
              <span>Cakupan Patroli Hari Ini</span>
              <span style={{ fontWeight: 700, color: '#0f172a' }}>
                {security_stats?.checked_areas_count || 0} / {security_stats?.total_areas || 0} Area
              </span>
            </div>
            <div style={{ height: 6, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden' }}>
              <div style={{
                width: `${security_stats?.total_areas ? Math.min(100, Math.round(((security_stats?.checked_areas_count || 0) / security_stats.total_areas) * 100)) : 0}%`,
                height: '100%',
                background: '#047857',
                borderRadius: 999,
              }} />
            </div>
          </div>
        </div>

        {/* Card 2: Tren Kunjungan (AreaChart with Harian/Mingguan/Bulanan pills) */}
        <div className="glass-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              <TrendingUp size={17} style={{ color: '#047857', flexShrink: 0 }} />
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                Tren Kunjungan
              </h2>
            </div>

            <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: 2, borderRadius: 8, flexShrink: 0 }}>
              {[
                { key: 'daily', label: 'Harian' },
                { key: 'weekly', label: 'Mingguan' },
                { key: 'monthly', label: 'Bulanan' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTrendMode(tab.key)}
                  style={{
                    border: 'none',
                    borderRadius: 6,
                    padding: '4px 8px',
                    fontSize: '0.6875rem',
                    fontWeight: trendMode === tab.key ? 700 : 500,
                    cursor: 'pointer',
                    background: trendMode === tab.key ? '#047857' : 'transparent',
                    color: trendMode === tab.key ? '#ffffff' : '#64748b',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ width: '100%', flex: 1, minHeight: 190 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="securityTrendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e2e8f0" strokeOpacity={0.9} />
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} axisLine={{ stroke: '#e2e8f0' }} tickLine={{ stroke: '#cbd5e1' }} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <Tooltip
                  formatter={(val) => [`${val} kunjungan`, 'Total']}
                  contentStyle={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: '6px 10px',
                    fontSize: 12,
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#047857"
                  strokeWidth={2.5}
                  fill="url(#securityTrendGradient)"
                  dot={{ r: 3.5, fill: '#047857', strokeWidth: 2, stroke: '#ffffff' }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 3: Aktivitas Terbaru (with quick Verify / Check-Out actions) */}
        <div className="glass-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Clock size={18} style={{ color: '#047857' }} />
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
                Aktivitas Terbaru
              </h2>
            </div>
            <Link to="/guests" style={{ fontSize: '0.75rem', fontWeight: 600, color: '#047857', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span>Lihat Semua</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          {!recent_guests || recent_guests.length === 0 ? (
            <div style={{ padding: '44px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.8125rem' }}>
              Belum ada aktivitas kunjungan terbaru.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, justifyContent: 'center' }}>
              {recent_guests.slice(0, 3).map((g) => {
                const isMagang = g.category === 'magang';
                const isVendor = g.category === 'vendor';
                const iconBg = isMagang ? '#eff6ff' : (isVendor ? '#fff7ed' : '#ecfdf5');
                const iconColor = isMagang ? '#2563eb' : (isVendor ? '#ea580c' : '#047857');
                const catLabel = isMagang ? 'Tamu Magang' : (isVendor ? 'Tamu Vendor' : 'Tamu Umum');
                const timeRef = g.check_in_at || g.submitted_at;
                const formattedClock = timeRef
                  ? new Date(timeRef).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                  : '-';
                const subLocation = isVendor ? (g.institution || catLabel) : (g.destination_division || catLabel);
                const photoSrc = g.guest_photo_url || g.identity_photo_url;

                return (
                  <div
                    key={g.id}
                    onClick={() => {
                      if (g.status === 'Menunggu Verifikasi') {
                        handleOpenVerifyModal(g);
                      } else if (g.status === 'Sedang Berkunjung') {
                        handleOpenCheckoutModal(g);
                      } else if (photoSrc) {
                        setDocModalMeta({ isPdf: false, externalUrl: '', downloadName: '', revokeOnClose: false });
                        setPhotoTitle(`Foto Tamu: ${g.name} (${g.institution})`);
                        setSelectedPhoto(photoSrc);
                      } else {
                        handleOpenDrilldown('guest_filter', { ...activePeriodQuery, status: g.status });
                      }
                    }}
                    title={`Klik untuk melihat / memproses data ${g.name}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid #f1f5f9',
                      background: '#f8fafc',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                      <div style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        background: iconBg,
                        color: iconColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}>
                        {isMagang ? <GraduationCap size={16} /> : (isVendor ? <Wrench size={16} /> : <Users size={16} />)}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {g.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 1 }}>
                          {subLocation} • {formattedClock} WIB
                        </div>
                      </div>
                    </div>

                    <div style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                      {g.status === 'Menunggu Verifikasi' ? (
                        <button
                          type="button"
                          onClick={() => handleOpenVerifyModal(g)}
                          className="btn btn-primary btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.72rem', whiteSpace: 'nowrap' }}
                        >
                          <CheckCircle size={12} />
                          <span>Verifikasi</span>
                        </button>
                      ) : g.status === 'Sedang Berkunjung' ? (
                        <button
                          type="button"
                          onClick={() => handleOpenCheckoutModal(g)}
                          disabled={actionLoading}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.72rem', color: '#b45309', whiteSpace: 'nowrap' }}
                        >
                          <LogOut size={12} />
                          <span>Check-Out</span>
                        </button>
                      ) : (
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: '#ecfdf5',
                          color: '#047857',
                          border: '1px solid #bbf7d0',
                          whiteSpace: 'nowrap',
                        }}>
                          Selesai
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* QUICK VERIFY MODAL */}
      {verifyingGuest && (
        <div className="modal-overlay" onClick={() => setVerifyingGuest(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                Verifikasi Tamu: {verifyingGuest.name}
              </h3>
              <button onClick={() => setVerifyingGuest(null)} className="btn btn-secondary btn-sm">
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 14, marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Instansi / Kampus / Perusahaan:</div>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{verifyingGuest.institution || '-'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Divisi / Unit Tujuan:</div>
                  <div style={{ fontWeight: 700, color: '#047857' }}>{verifyingGuest.destination_division || '-'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Bertemu Dengan:</div>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{verifyingGuest.meeting_with || '-'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Jenis Identitas:</div>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{verifyingGuest.identity_type || 'KTP'}</div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', marginBottom: 16 }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', marginBottom: 3 }}>
                  Keperluan Kunjungan:
                </div>
                <div style={{ fontSize: '0.84rem', color: '#0f172a', lineHeight: 1.45, whiteSpace: 'pre-line' }}>
                  {verifyingGuest.purpose || '-'}
                </div>
              </div>

              {/* Foto Diri Tamu / Identitas Preview */}
              {(verifyingGuest.guest_photo_url || verifyingGuest.identity_photo_url) && (
                <div style={{ marginBottom: 18 }}>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 6 }}>
                    {verifyingGuest.guest_photo_url ? 'Foto Diri / Wajah Tamu:' : 'Dokumentasi KTP / Identitas:'}
                  </div>
                  <img
                    src={verifyingGuest.guest_photo_url || verifyingGuest.identity_photo_url}
                    alt="Foto Tamu"
                    style={{ width: '100%', maxHeight: 200, objectFit: 'contain', background: '#f8fafc', borderRadius: 8, border: '1px solid #cbd5e1' }}
                  />
                </div>
              )}

              {/* Info Khusus Vendor: Surat Rekomendasi / Izin Kerja & Barang Bawaan Masuk */}
              {verifyingGuest.category === 'vendor' && (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: 12, marginBottom: 14 }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#92400e', marginBottom: 2 }}>
                    No. Surat Rekomendasi / Izin Kerja:
                  </div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#78350f', fontFamily: 'monospace', marginBottom: 8 }}>
                    {verifyingGuest.work_order_number || '-'}
                  </div>

                  {(verifyingGuest.has_work_order_document || verifyingGuest.work_order_document_url) && (
                    <div style={{ marginBottom: 10 }}>
                      <button
                        type="button"
                        onClick={() => handleOpenWorkOrderDoc(verifyingGuest)}
                        disabled={docLoading}
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%', justifyContent: 'center', fontSize: '0.75rem', background: '#ffffff', borderColor: '#fcd34d', color: '#92400e', gap: 6, padding: '6px 12px' }}
                      >
                        <FileText size={14} />
                        <span>{docLoading ? 'Memuat Lampiran...' : 'Buka & Periksa Lampiran Surat (PDF / Foto)'}</span>
                      </button>
                    </div>
                  )}

                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#92400e', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Package size={14} style={{ color: '#b45309' }} />
                    <span>Daftar Barang Bawaan Masuk (Pemeriksaan Security):</span>
                  </div>
                  <div style={{ fontSize: '0.8125rem', color: '#78350f', background: '#ffffff', padding: '8px 10px', borderRadius: 6, border: '1px solid #fef08a', whiteSpace: 'pre-line' }}>
                    {verifyingGuest.items_brought_in || 'Tidak ada catatan barang bawaan masuk'}
                  </div>
                </div>
              )}

              {/* 1. Pilihan Lantai Tujuan */}
              <div style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                marginBottom: 12
              }}>
                <label style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0369a1', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Building2 size={16} style={{ color: '#0284c7' }} />
                  <span>Lantai Tujuan:</span>
                </label>
                <CustomSelect
                  value={destinationFloor}
                  onChange={(val) => setDestinationFloor(val)}
                  controlStyle={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}
                  options={[
                    { value: 'Lantai 11', label: 'Lantai 11' },
                    { value: 'Lantai 15', label: 'Lantai 15' },
                    { value: 'Lantai 16', label: 'Lantai 16' },
                  ]}
                />
              </div>

              {/* 2. Nomor Kartu Akses Fisik (Input Manual Security) */}
              <div style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                marginBottom: 12
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem', fontWeight: 700, color: '#1e40af' }}>
                    <CreditCard size={16} />
                    <span>No. Kartu Akses Fisik <span style={{ color: '#dc2626' }}>*</span></span>
                  </label>
                  <span style={{
                    padding: '2px 8px',
                    background: verifyingGuest.category === 'magang' ? '#f8fafc' : (verifyingGuest.category === 'vendor' ? '#fefce8' : '#ffffff'),
                    color: verifyingGuest.category === 'magang' ? '#475569' : (verifyingGuest.category === 'vendor' ? '#92400e' : '#1d4ed8'),
                    border: verifyingGuest.category === 'magang' ? '1px solid #cbd5e1' : (verifyingGuest.category === 'vendor' ? '1px solid #fde68a' : '1px solid #93c5fd'),
                    borderRadius: 4,
                    fontSize: '0.75rem',
                    fontWeight: 600
                  }}>
                    {verifyingGuest.category === 'magang' ? 'Kartu Magang' : (verifyingGuest.category === 'vendor' ? 'Kartu Vendor' : 'Kartu Tamu')}
                  </span>
                </div>

                <input
                  type="text"
                  className="form-input"
                  value={verifyCardNumber}
                  onChange={(e) => setVerifyCardNumber(e.target.value)}
                  placeholder="Masukkan nomor kartu (contoh: 001, 012)"
                  style={{ fontFamily: 'monospace', fontSize: '1rem', fontWeight: 700, color: '#1e3a8a', background: '#ffffff' }}
                />
                <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: 6 }}>
                  Masukkan nomor kartu akses fisik sesuai dengan kartu yang diserahkan oleh petugas security.
                </div>
              </div>

              {/* 3. Penitipan ID checkbox + cek ulang dropdown */}
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                marginBottom: 12
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: depositChecked ? 10 : 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      type="checkbox"
                      id="deposit-check"
                      checked={depositChecked}
                      onChange={(e) => setDepositChecked(e.target.checked)}
                      style={{ width: 18, height: 18, accentColor: '#059669' }}
                    />
                    <label htmlFor="deposit-check" style={{ fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer', color: '#065f46' }}>
                      Penitipan Identitas di Pos Security
                    </label>
                  </div>
                  {verifyingGuest?.identity_type && (
                    <span style={{ fontSize: '0.6875rem', fontWeight: 700, background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 4, border: '1px solid #86efac' }}>
                      Pilihan di Form: {verifyingGuest.identity_type}
                    </span>
                  )}
                </div>

                {depositChecked && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#065f46', marginBottom: 4, display: 'block' }}>
                        Jenis Identitas yang Dititipkan (Cek Ulang Security):
                      </label>
                      <CustomSelect
                        value={depositIdentityType}
                        onChange={(val) => setDepositIdentityType(val)}
                        controlStyle={{ fontSize: '0.8125rem', fontWeight: 600, background: '#ffffff' }}
                        options={[
                          { value: 'KTP', label: 'KTP (Kartu Tanda Penduduk)' },
                          { value: 'SIM', label: 'SIM (Surat Izin Mengemudi)' },
                          { value: 'ID Card', label: 'ID Card Pegawai / Vendor / Pelajar' },
                          { value: 'Passport', label: 'Passport' },
                          { value: 'Lainnya', label: 'Lainnya' },
                        ]}
                      />
                    </div>
                    <span style={{ fontSize: '0.7rem', color: '#15803d' }}>
                      *Otomatis mengikuti pilihan dari form tamu. Petugas security dapat mengecek ulang atau mengubah jenis identitas via dropdown.
                    </span>
                  </div>
                )}
              </div>

              {/* 4. Catatan Tambahan (Opsional) */}
              <div style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px'
              }}>
                <label style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <FileText size={16} style={{ color: '#047857' }} />
                  <span>Catatan Tambahan (Opsional):</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Nomor surat tugas / info tambahan tamu..."
                  value={verifyGuestNotes}
                  onChange={(e) => setVerifyGuestNotes(e.target.value)}
                  style={{ fontSize: '0.8125rem' }}
                />
                <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                  *Security dapat menginput nomor surat tugas atau catatan sebelum konfirmasi verifikasi.
                </span>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setVerifyingGuest(null)} className="btn btn-secondary">
                Batal
              </button>
              <button onClick={submitVerify} className="btn btn-success" disabled={actionLoading}>
                <CheckCircle size={16} />
                <span>{actionLoading ? 'Memproses...' : 'Konfirmasi & Izinkan Masuk'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK CHECK-OUT MODAL */}
      {checkingOutGuest && (
        <div className="modal-overlay" onClick={() => setCheckingOutGuest(null)}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: (checkingOutGuest.category === 'vendor' || checkingOutGuest.items_brought_in) ? 700 : 500,
              width: '94vw'
            }}
          >
            <div className="modal-header">
              <h3 style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                Check-Out Pengunjung: {checkingOutGuest.name}
              </h3>
              <button onClick={() => setCheckingOutGuest(null)} className="btn btn-secondary btn-sm">
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.875rem', color: '#475569', marginBottom: 16 }}>
                Konfirmasi bahwa {checkingOutGuest.category === 'magang' ? 'anak magang' : (checkingOutGuest.category === 'vendor' ? 'vendor' : 'tamu')} <strong>{checkingOutGuest.name}</strong> ({checkingOutGuest.institution}) telah selesai berkunjung dan keluar dari gedung. Kartu akses fisik dikembalikan dan identitas otomatis dicatat kembali.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: 12, marginBottom: 16 }}>
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: 10, borderRadius: 8 }}>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Nomor Kartu Akses:</div>
                  <div style={{ fontWeight: 700, color: '#1e40af', fontFamily: 'monospace' }}>
                    {checkingOutGuest.card_number ? `No. ${checkingOutGuest.card_number}` : '-'}
                  </div>
                </div>
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: 10, borderRadius: 8 }}>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Kategori Kunjungan:</div>
                  <div style={{ fontWeight: 700, color: checkingOutGuest.category === 'magang' ? '#475569' : (checkingOutGuest.category === 'vendor' ? '#92400e' : '#047857') }}>
                    {checkingOutGuest.category === 'magang' ? 'Anak Magang' : (checkingOutGuest.category === 'vendor' ? 'Vendor / Kontraktor' : 'Tamu Umum')}
                  </div>
                </div>
              </div>

              {(checkingOutGuest.category === 'vendor' || checkingOutGuest.items_brought_in) && (
                <div>
                  {checkingOutGuest.work_order_number && (
                    <div style={{ marginBottom: 10, fontSize: '0.75rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 10px', fontWeight: 600 }}>
                      No. Surat Rekomendasi / Izin Kerja: <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{checkingOutGuest.work_order_number}</span>
                    </div>
                  )}

                  <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>
                    Perbandingan Barang Bawaan Vendor (Masuk vs Keluar):
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', gap: 12 }}>
                    {/* Kiri: Barang Masuk */}
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: 12, borderRadius: 8, display: 'flex', flexDirection: 'column' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#065f46', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Package size={15} style={{ color: '#059669' }} />
                        <span>Barang Masuk (Saat Registrasi):</span>
                      </div>
                      <div style={{
                        fontSize: '0.8125rem',
                        color: '#1e293b',
                        background: '#ffffff',
                        padding: '10px 12px',
                        borderRadius: 6,
                        border: '1px solid #dcfce7',
                        whiteSpace: 'pre-line',
                        flex: 1,
                        minHeight: 96
                      }}>
                        {checkingOutGuest.items_brought_in || 'Tidak ada catatan barang bawaan masuk'}
                      </div>
                    </div>

                    {/* Kanan: Form Barang Keluar */}
                    <div style={{ background: '#fefce8', border: '1px solid #fde68a', padding: 12, borderRadius: 8, display: 'flex', flexDirection: 'column' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#713f12', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <LogOut size={15} style={{ color: '#a16207' }} />
                          <span>Form Barang Keluar (Cek Security): {checkingOutGuest.category === 'vendor' && <span style={{ color: '#dc2626' }}>*</span>}</span>
                        </label>
                        {checkingOutGuest.items_brought_in && (
                          <button
                            type="button"
                            onClick={() => setCheckoutItemsBroughtOut(checkingOutGuest.items_brought_in)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.6875rem', padding: '2px 8px', background: '#ffffff', borderColor: '#fcd34d', color: '#92400e' }}
                            title="Salin daftar barang masuk jika semua peralatan yang keluar sama"
                          >
                            Samakan Masuk
                          </button>
                        )}
                      </div>
                      <VendorItemsSelect
                        value={checkoutItemsBroughtOut || ''}
                        onChange={(val) => setCheckoutItemsBroughtOut(val)}
                        placeholder="-- Pilih Barang Keluar (Bisa Pilih Lebih dari 1) --"
                        theme="amber"
                      />
                    </div>
                  </div>

                  <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 8, display: 'block' }}>
                    *Security wajib memeriksa fisik barang keluar vendor dan membandingkannya dengan daftar barang masuk sebelum konfirmasi check-out.
                  </span>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button onClick={() => setCheckingOutGuest(null)} className="btn btn-secondary">
                Batal
              </button>
              <button onClick={submitCheckout} className="btn btn-warning" disabled={actionLoading} style={{ background: '#d97706', color: '#ffffff' }}>
                <LogOut size={16} />
                <span>{actionLoading ? 'Memproses...' : 'Konfirmasi Check-Out & Kembalikan ID'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Drilldown Modal */}
      <DashboardDrilldownModal
        modal={drilldownModal}
        onClose={() => setDrilldownModal((p) => ({ ...p, isOpen: false }))}
        onSearchChange={(q) => setDrilldownModal((p) => ({ ...p, searchQuery: q }))}
        onOpenPhoto={(src, title) => {
          setDocModalMeta({ isPdf: false, externalUrl: '', downloadName: '', revokeOnClose: false });
          setPhotoTitle(title);
          setSelectedPhoto(src);
        }}
        onVerifyGuest={handleOpenVerifyModal}
        onCheckoutGuest={handleOpenCheckoutModal}
        actionLoading={actionLoading}
      />

      {/* Image & Document Modal */}
      <ImageModal
        isOpen={!!selectedPhoto}
        onClose={handleCloseMediaModal}
        src={selectedPhoto}
        title={photoTitle}
        isPdf={docModalMeta.isPdf}
        externalUrl={docModalMeta.externalUrl}
        downloadName={docModalMeta.downloadName}
      />
    </div>
  );
};

export default SecurityDashboard;
