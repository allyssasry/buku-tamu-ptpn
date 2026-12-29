import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { readFastCache, writeFastCache } from '../utils/fastCache';
import StatusBadge from '../components/StatusBadge';
import ImageModal from '../components/ImageModal';
import DashboardPeriodFilter, { parseDashboardFilter } from '../components/DashboardPeriodFilter';
import DashboardDrilldownModal from '../components/DashboardDrilldownModal';
import {
  Users,
  ShieldCheck,
  TrendingUp,
  BarChart2,
  Eye,
  Calendar,
  GraduationCap,
  Search,
  X,
  ArrowRight,
  Clock,
  CheckCircle2,
  Building2,
  Wrench,
  PieChart as PieChartIcon
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LabelList,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';

const PERIOD_LABELS = {
  today: 'Hari Ini',
  week: 'Minggu Ini',
  month: 'Bulan Ini',
  all: 'Semua Waktu',
};

const TREND_TABS = [
  { key: 'daily', label: 'Harian' },
  { key: 'weekly', label: 'Mingguan' },
  { key: 'monthly', label: 'Bulanan' },
];

const DIVISION_TABS = [
  { key: 'all', label: 'Semua' },
  { key: 'direksi', label: 'Jajaran Direktur (5)' },
  { key: 'divisi', label: 'Divisi & PMO (14)' },
];

const AdminDashboard = () => {
  const [data, setData] = useState(() => readFastCache('dashboard'));
  const [loading, setLoading] = useState(() => !readFastCache('dashboard'));
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [photoTitle, setPhotoTitle] = useState('');

  // Visual filter states matching reference dashboard
  const [periodFilter, setPeriodFilter] = useState('month'); // 'today' | 'week' | 'month' | 'all' | 'custom:YYYY-MM'
  const [trendMode, setTrendMode] = useState('daily'); // 'daily' | 'weekly' | 'monthly'

  // Modal for full 19 Official Divisions matrix
  const [divisionModalOpen, setDivisionModalOpen] = useState(false);
  const [divisionFilter, setDivisionFilter] = useState('all');
  const [divisionSearch, setDivisionSearch] = useState('');

  // Interactive Drilldown Modal state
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
      console.error('Gagal memuat dashboard admin:', err);
      if (!silent) {
        setErrorMessage(
          err.code === 'ECONNABORTED'
            ? 'Koneksi ke server dashboard melebihi batas waktu (timeout). Silakan klik Coba Lagi.'
            : (err.response?.data?.message || 'Gagal memuat data metrik dashboard dari server.')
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
      enabled: !drilldownModal.isOpen && !divisionModalOpen && !selectedPhoto,
    }
  );

  const handleCardClick = async (type, extraParams = {}) => {
    setDrilldownModal({
      isOpen: true,
      loading: true,
      type,
      title: 'Memuat Rincian Data...',
      subtitle: 'Mengambil data dari server...',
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
      console.error('Gagal memuat drilldown dashboard:', err);
      setDrilldownModal((prev) => ({
        ...prev,
        loading: false,
        title: 'Gagal Memuat Data',
        subtitle: err.code === 'ECONNABORTED'
          ? 'Koneksi ke server melebihi batas waktu (timeout). Silakan coba kembali.'
          : (err.response?.data?.message || 'Terjadi kendala saat mengambil rincian data. Silakan coba kembali.'),
      }));
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-secondary)' }}>
        Memuat Metrik Dashboard Perusahaan...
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
            Gagal Memuat Metrik Dashboard
          </div>
          <p style={{ color: '#7f1d1d', fontSize: '0.875rem', marginBottom: 18, lineHeight: 1.5 }}>
            {errorMessage || 'Tidak dapat terhubung ke server untuk memuat metrik kunjungan dan keamanan.'}
          </p>
          <button className="btn btn-primary" onClick={() => fetchDashboard()} style={{ margin: '0 auto' }}>
            Coba Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  const { guest_stats, security_stats, recent_guests } = data || {};
  const { division_monitoring } = guest_stats || {};
  const waitingCount = Number(guest_stats?.by_status?.['Menunggu Verifikasi'] || 0);
  const availableMonths = guest_stats?.available_months || [];
  const periodSummary = guest_stats?.period_summaries?.[periodFilter] || guest_stats?.period_summary;
  const activePeriodLabel =
    periodSummary?.label ||
    (periodFilter.startsWith('custom:')
      ? (availableMonths.find((m) => `custom:${m.value}` === periodFilter)?.label || periodFilter.slice(7))
      : PERIOD_LABELS[periodFilter] || 'Bulan Ini');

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
  const chartPieData = hasPieData
    ? pieSlices.filter((s) => s.value > 0)
    : [{ key: 'empty', name: 'Kosong', value: 1, color: '#e2e8f0' }];

  // 2. Top 5 Divisions horizontal progress data (filtered by selected month / period)
  const topDivisions = (periodSummary?.by_division || guest_stats?.by_division || []).slice(0, 5).map((d) => ({
    name: d.division || 'Lainnya',
    count: Number(d.count || 0),
  }));
  const maxDivisionCount = Math.max(1, ...topDivisions.map((d) => d.count));

  // 3. Floor Bar Chart data (filtered by selected month / period)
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

  // 5. Filtered 19 Official Divisions for Detail Modal
  const filteredDivisions = (division_monitoring || []).filter((div) => {
    const isDireksi = Boolean(div.is_direksi || div.division?.startsWith('Direktur'));
    if (divisionFilter === 'direksi' && !isDireksi) return false;
    if (divisionFilter === 'divisi' && isDireksi) return false;
    if (divisionSearch) {
      return (div.division || '').toLowerCase().includes(divisionSearch.toLowerCase().trim());
    }
    return true;
  });

  const kpiCards = [
    {
      title: 'Total Pengunjung Hari Ini',
      value: guest_stats?.today || 0,
      sub: `${waitingCount} menunggu • ${guest_stats?.vendor_today || 0} vendor`,
      icon: Users,
      onClick: () => handleCardClick('today_guests'),
    },
    {
      title: 'Total Pemeriksaan Security',
      value: security_stats?.checks_today || 0,
      sub:
        Number(security_stats?.checks_today || 0) > Number(security_stats?.checked_areas_count || 0)
          ? `${security_stats?.checked_areas_count || 0} dari ${security_stats?.total_areas || 0} area unik (${security_stats?.checks_today || 0}x pengecekan)`
          : `${security_stats?.checked_areas_count || 0} dari ${security_stats?.total_areas || 0} area hari ini`,
      icon: ShieldCheck,
      onClick: () => handleCardClick('checks_today'),
    },
    {
      title: periodFilter === 'all'
        ? 'Total Semua Kunjungan'
        : periodFilter === 'today'
        ? 'Kunjungan Hari Ini'
        : periodFilter === 'week'
        ? 'Kunjungan Minggu Ini'
        : periodFilter.startsWith('custom:')
        ? `Kunjungan ${availableMonths.find((m) => `custom:${m.value}` === periodFilter)?.short_label || ''}`
        : 'Total Kunjungan Bulan Ini',
      value: (periodSummary?.total ?? guest_stats?.this_month ?? 0).toLocaleString('id-ID'),
      sub: `Bulan ini: ${guest_stats?.this_month || 0} • Semua: ${guest_stats?.total_all || 0}`,
      icon: Calendar,
      onClick: () => handleCardClick('period_guests', parseDashboardFilter(periodFilter)),
    },
    {
      title: 'Sedang di Gedung',
      value: guest_stats?.currently_in || 0,
      sub: 'Pengunjung aktif di area',
      icon: Building2,
      onClick: () => handleCardClick('currently_in'),
    },
  ];

  return (
    <div>
      {/* Top Header */}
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
            Dashboard Buku Tamu
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Pantau kunjungan tamu di lingkungan PTPN secara real-time.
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

          <Link to="/reports" className="btn btn-primary btn-sm" style={{ padding: '9px 14px' }}>
            <BarChart2 size={15} />
            <span>Laporan Lengkap</span>
          </Link>
        </div>
      </div>

      {/* ROW 1: 4 KPI Stat Cards (Clickable for Drilldown) */}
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
                background: '#ecfdf5',
                color: '#047857',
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
                        handleCardClick('guest_filter', {
                          ...parseDashboardFilter(periodFilter),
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
                      handleCardClick('guest_filter', {
                        ...parseDashboardFilter(periodFilter),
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

        {/* Card 2: Tamu per Divisi (Top 5 Horizontal Bars) */}
        <div className="glass-card" style={{ padding: '18px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={18} style={{ color: '#047857' }} />
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
                Tamu per Divisi
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setDivisionModalOpen(true)}
              style={{
                border: 'none',
                background: 'transparent',
                padding: 0,
                cursor: 'pointer',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: '#047857',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <span>Lihat Detail</span>
              <ArrowRight size={13} />
            </button>
          </div>

          {topDivisions.length === 0 ? (
            <div style={{ padding: '48px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.8125rem' }}>
              Belum ada data kunjungan per divisi.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {topDivisions.map((div, idx) => {
                const widthPct = Math.max(8, Math.round((div.count / maxDivisionCount) * 100));
                return (
                  <button
                    key={div.name}
                    type="button"
                    onClick={() => handleCardClick('division', { division: div.name, ...parseDashboardFilter(periodFilter) })}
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
                    title={`Klik untuk rincian tamu ${div.name}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <span
                        style={{
                          fontSize: '0.78rem',
                          color: '#334155',
                          fontWeight: 600,
                          lineHeight: 1.25,
                        }}
                      >
                        {div.name}
                      </span>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0f172a', flexShrink: 0 }}>
                        {div.count}
                      </span>
                    </div>
                    <div style={{ height: 8, background: '#f1f5f9', borderRadius: 999, overflow: 'hidden', width: '100%' }}>
                      <div style={{
                        width: `${widthPct}%`,
                        height: '100%',
                        background: idx === 0 ? '#047857' : (idx === 1 ? '#6ee7b7' : '#a7f3d0'),
                        borderRadius: 999,
                      }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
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
                        handleCardClick('floor', { floor: entry.rawFloor, ...parseDashboardFilter(periodFilter) });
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
              <span>Lihat Detail</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, flex: 1, alignItems: 'stretch' }}>
            <button
              type="button"
              onClick={() => handleCardClick('checked_areas')}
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
              onClick={() => handleCardClick('active_sessions')}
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
              onClick={() => handleCardClick('unchecked_areas')}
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
              {TREND_TABS.map((tab) => (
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
                  <linearGradient id="adminTrendGradient" x1="0" y1="0" x2="0" y2="1">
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
                  fill="url(#adminTrendGradient)"
                  dot={{ r: 3.5, fill: '#047857', strokeWidth: 2, stroke: '#ffffff' }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 3: Aktivitas Terbaru */}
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

                const statusBadgeStyle =
                  g.status === 'Menunggu Verifikasi'
                    ? { bg: '#fffbeb', color: '#b45309', border: '#fde68a', text: 'Menunggu' }
                    : g.status === 'Sedang Berkunjung'
                    ? { bg: '#ecfdf5', color: '#047857', border: '#bbf7d0', text: 'Berkunjung' }
                    : { bg: '#f1f5f9', color: '#475569', border: '#e2e8f0', text: 'Selesai' };

                return (
                  <div
                    key={g.id}
                    onClick={() => {
                      if (photoSrc) {
                        setSelectedPhoto(photoSrc);
                        setPhotoTitle(`Foto Tamu: ${g.name} (${g.institution})`);
                      } else {
                        handleCardClick('guest_filter', { status: g.status });
                      }
                    }}
                    title={photoSrc ? `Klik untuk melihat foto ${g.name}` : `Lihat daftar tamu (${g.status})`}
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

                    <span style={{
                      flexShrink: 0,
                      fontSize: '0.6875rem',
                      fontWeight: 700,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: statusBadgeStyle.bg,
                      color: statusBadgeStyle.color,
                      border: `1px solid ${statusBadgeStyle.border}`,
                      whiteSpace: 'nowrap',
                    }}>
                      {statusBadgeStyle.text}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODAL MATRIKS 19 DIVISI RESMI & JAJARAN DIREKSI (via "Lihat Detail" di Tamu per Divisi) */}
      {divisionModalOpen && (
        <div className="modal-overlay" onClick={() => setDivisionModalOpen(false)}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 1020,
              width: '95%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 16,
              overflow: 'hidden',
            }}
          >
            <div className="modal-header" style={{ background: '#f8fafc', padding: '16px 22px', borderBottom: '1px solid #e2e8f0' }}>
              <div>
                <h2 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Matriks Rekapan 19 Divisi Resmi & Jajaran Direksi
                </h2>
                <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '3px 0 0 0' }}>
                  Sebaran lantai, status pengunjung aktif, dan akumulasi kunjungan per unit kerja
                </p>
              </div>
              <button type="button" onClick={() => setDivisionModalOpen(false)} className="btn btn-secondary btn-sm">
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '16px 22px', overflowY: 'auto', flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <div style={{ display: 'inline-flex', flexWrap: 'wrap', background: '#f1f5f9', padding: 3, borderRadius: 8 }}>
                  {DIVISION_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setDivisionFilter(tab.key)}
                      style={{
                        border: 'none',
                        background: divisionFilter === tab.key ? '#047857' : 'transparent',
                        color: divisionFilter === tab.key ? '#ffffff' : '#64748b',
                        fontWeight: divisionFilter === tab.key ? 700 : 500,
                        padding: '5px 11px',
                        borderRadius: 6,
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Cari nama divisi..."
                    value={divisionSearch}
                    onChange={(e) => setDivisionSearch(e.target.value)}
                    style={{
                      padding: '6px 10px 6px 30px',
                      fontSize: '0.8125rem',
                      border: '1px solid #cbd5e1',
                      borderRadius: 8,
                      outline: 'none',
                      width: 210,
                    }}
                  />
                </div>
              </div>

              <div className="table-container" style={{ maxHeight: '55vh', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 10 }}>
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th style={{ width: 42, textAlign: 'center' }}>#</th>
                      <th>Divisi / Jajaran Direksi</th>
                      <th>Sebaran Lantai</th>
                      <th>Sedang Aktif</th>
                      <th>Hari Ini</th>
                      <th>Total Tamu</th>
                      <th style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDivisions.length > 0 ? (
                      filteredDivisions.map((div, idx) => (
                        <tr key={div.division}>
                          <td style={{ textAlign: 'center', color: '#94a3b8', fontSize: '0.75rem', fontWeight: 600 }}>
                            {idx + 1}
                          </td>
                          <td style={{ fontWeight: 600, color: '#0f172a' }}>{div.division}</td>
                          <td>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {div.floors && div.floors.length > 0 ? (
                                div.floors.map((fl) => (
                                  <span key={fl.floor} style={{
                                    fontSize: '0.6875rem',
                                    fontWeight: 600,
                                    background: '#f1f5f9',
                                    color: '#475569',
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    border: '1px solid #cbd5e1',
                                  }}>
                                    {fl.floor} ({fl.total})
                                  </span>
                                ))
                              ) : (
                                <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>-</span>
                              )}
                            </div>
                          </td>
                          <td>
                            {div.currently_in > 0 ? (
                              <span style={{
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                color: '#047857',
                                background: '#ecfdf5',
                                padding: '2px 8px',
                                borderRadius: 6,
                              }}>
                                {div.currently_in} Aktif
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>0</span>
                            )}
                          </td>
                          <td style={{ fontSize: '0.8125rem', color: '#475569', fontWeight: div.today > 0 ? 700 : 400 }}>
                            {div.today || 0}
                          </td>
                          <td style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.875rem' }}>
                            {div.total}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setDivisionModalOpen(false);
                                handleCardClick('division', { division: div.division });
                              }}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                            >
                              <Eye size={13} />
                              <span style={{ marginLeft: 4 }}>Lihat</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: '#94a3b8', fontSize: '0.8125rem' }}>
                          Tidak ditemukan divisi dengan kata kunci "{divisionSearch}"
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INTERACTIVE DRILLDOWN MODAL */}
      <DashboardDrilldownModal
        modal={drilldownModal}
        onClose={() => setDrilldownModal((p) => ({ ...p, isOpen: false }))}
        onSearchChange={(q) => setDrilldownModal((p) => ({ ...p, searchQuery: q }))}
        onOpenPhoto={(src, title) => {
          setSelectedPhoto(src);
          setPhotoTitle(title);
        }}
      />

      {/* Image Zoom Modal */}
      <ImageModal
        isOpen={!!selectedPhoto}
        onClose={() => setSelectedPhoto(null)}
        src={selectedPhoto}
        title={photoTitle}
      />
    </div>
  );
};

export default AdminDashboard;
