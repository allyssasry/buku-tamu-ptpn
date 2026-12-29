import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { readFastCache, writeFastCache } from '../utils/fastCache';
import {
  DoorOpen,
  Calendar,
  Clock,
  Users,
  Building2,
  Phone,
  Search,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  LayoutGrid,
  Columns,
  Webhook,
  Copy,
  Check,
  X,
  UserCheck,
  Play,
  Trash2,
} from 'lucide-react';

const getTodayWibDate = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    return parts;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const formatReadableDate = (isoDate) => {
  if (!isoDate) return '-';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const formatSyncedTime = (isoString) => {
  if (!isoString) return 'Belum ada kiriman webhook';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getMeetingTypeBadgeStyle = (meetingType) => {
  const lower = String(meetingType || '').toLowerCase();
  if (lower.includes('eksternal') || lower.includes('external')) {
    return {
      bg: '#ecfdf5',
      border: '#a7f3d0',
      text: '#047857',
      cardBg: '#f0fdf4',
      cardBorder: '#86efac',
      label: 'Rapat Eksternal',
    };
  }
  return {
    bg: '#fffbeb',
    border: '#fde68a',
    text: '#b45309',
    cardBg: '#fefce8',
    cardBorder: '#fde047',
    label: meetingType || 'Rapat Internal',
  };
};

const getBookingStatusBadge = (status, isOngoingNow) => {
  const lower = String(status || '').toLowerCase();
  if (isOngoingNow) {
    return { bg: '#047857', text: '#ffffff', border: '#047857', label: 'Sedang Berlangsung' };
  }
  if (lower.includes('batal') || lower.includes('cancel') || lower.includes('tolak')) {
    return { bg: '#fef2f2', text: '#dc2626', border: '#fecaca', label: status || 'Dibatalkan' };
  }
  if (lower.includes('tunggu') || lower.includes('pend')) {
    return { bg: '#fffbeb', text: '#b45309', border: '#fde68a', label: 'Menunggu' };
  }
  return { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0', label: status || 'Disetujui' };
};

const MeetingRoomsPage = () => {
  const { isAdmin } = useAuth();

  const [selectedDate, setSelectedDate] = useState(getTodayWibDate);
  const [selectedFloor, setSelectedFloor] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'matrix'

  const [initialMeetingCache] = useState(() => readFastCache('meeting_rooms_today'));
  const initialSilentFetchRef = useRef(Boolean(initialMeetingCache));
  const [loading, setLoading] = useState(() => !initialMeetingCache);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [scheduleData, setScheduleData] = useState(
    () =>
      initialMeetingCache || {
        date: getTodayWibDate(),
        is_today: true,
        server_time_wib: '',
        available_floors: [],
        summary: {
          total_rooms: 0,
          occupied_now: 0,
          total_bookings: 0,
          approved_count: 0,
          pending_count: 0,
          external_count: 0,
          internal_count: 0,
          demo_count: 0,
          demo_total_count: 0,
          last_synced_at: null,
        },
        rooms: [],
        bookings: [],
        webhook_secret_configured: false,
      }
  );

  const [isWebhookModalOpen, setIsWebhookModalOpen] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);
  const [demoNotice, setDemoNotice] = useState(null);

  const fetchSchedule = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) setLoading(true);
        else setRefreshing(true);

        const res = await api.get('/meeting-rooms/schedule', {
          params: {
            date: selectedDate || undefined,
            floor: selectedFloor !== 'all' ? selectedFloor : undefined,
            status: statusFilter !== 'all' ? statusFilter : undefined,
            search: search.trim() || undefined,
          },
        });

        setScheduleData(res.data);
        setErrorMsg('');
        if (
          selectedFloor === 'all' &&
          statusFilter === 'all' &&
          !search.trim() &&
          selectedDate === getTodayWibDate()
        ) {
          writeFastCache('meeting_rooms_today', res.data);
        }
      } catch (err) {
        console.error('Gagal memuat jadwal ruang rapat:', err);
        setErrorMsg(
          err.response?.data?.message ||
            'Gagal memuat jadwal ruang rapat dari server.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedDate, selectedFloor, statusFilter, search]
  );

  useEffect(() => {
    if (initialSilentFetchRef.current) {
      initialSilentFetchRef.current = false;
      fetchSchedule({ silent: true });
    } else {
      fetchSchedule();
    }
  }, [fetchSchedule]);

  useAutoRefresh(() => fetchSchedule({ silent: true }), {
    intervalMs: 5000,
    enabled: !isWebhookModalOpen,
  });

  const webhookEndpointUrl = useMemo(() => {
    const base = api.defaults?.baseURL || '/api';
    if (base.startsWith('http')) {
      return `${base.replace(/\/$/, '')}/webhooks/one-ga/meeting-rooms`;
    }
    return `${window.location.origin}${base.replace(/\/$/, '')}/webhooks/one-ga/meeting-rooms`;
  }, []);

  const sampleBatchPayload = useMemo(
    () =>
      JSON.stringify(
        {
          event: 'sync_schedule',
          date: selectedDate,
          floor: 'Lantai 11',
          company: 'Holding Perkebunan',
          regional: 'Holding Perkebunan',
          replace_date: true,
          bookings: [
            {
              external_id: 'ONEGA-1001',
              room_name: 'Ruang Rapat Harmonis',
              room_capacity: 10,
              floor: 'Lantai 11',
              start_time: '08:00',
              end_time: '17:00',
              title: 'Ruang Meeting BPK RI',
              division: 'DIVISI SATUAN PENGAWASAN INTERN',
              meeting_type: 'Rapat Eksternal',
              status: 'Disetujui',
              participants_count: 15,
              pic_name: 'Heru',
              pic_phone: '089643258478',
            },
          ],
        },
        null,
        2
      ),
    [selectedDate]
  );

  const handleCopyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleResetFilters = () => {
    setSelectedDate(getTodayWibDate());
    setSelectedFloor('all');
    setStatusFilter('all');
    setSearch('');
  };

  const handleSimulateWebhook = async () => {
    setSimulating(true);
    setDemoNotice(null);
    try {
      const res = await api.post('/meeting-rooms/simulate-webhook', {
        date: selectedDate || getTodayWibDate(),
      });
      setDemoNotice({
        type: 'success',
        text: res.data?.message || 'Simulasi webhook ONE GA berhasil dijalankan.',
      });
      setIsWebhookModalOpen(false);
      await fetchSchedule({ silent: false });
    } catch (err) {
      setDemoNotice({
        type: 'error',
        text: err.response?.data?.message || 'Gagal menjalankan simulasi webhook.',
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleClearDemoData = async () => {
    setClearingDemo(true);
    setDemoNotice(null);
    try {
      const res = await api.delete('/meeting-rooms/demo-data');
      setDemoNotice({
        type: 'success',
        text: res.data?.message || 'Data simulasi berhasil dibersihkan.',
      });
      await fetchSchedule({ silent: false });
    } catch (err) {
      setDemoNotice({
        type: 'error',
        text: err.response?.data?.message || 'Gagal menghapus data simulasi.',
      });
    } finally {
      setClearingDemo(false);
    }
  };

  const { summary, rooms, bookings, available_floors: availableFloors } = scheduleData;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
              Jadwal Ruang Rapat
            </h1>
            <span
              style={{
                fontSize: '0.6875rem',
                fontWeight: 600,
                padding: '3px 9px',
                borderRadius: 9999,
                background: '#ecfdf5',
                color: '#047857',
                border: '1px solid #a7f3d0',
              }}
            >
              Sinkronisasi ONE GA (Read-Only)
            </span>
          </div>
          <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
            Pantau ruangan yang sedang digunakan, agenda rapat, divisi pemakai, dan PIC secara langsung.
          </p>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginTop: 6,
              fontSize: '0.75rem',
              color: '#64748b',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Clock size={13} color="#047857" />
              Sinkronisasi terakhir: <strong style={{ color: '#334155' }}>{formatSyncedTime(summary.last_synced_at)}</strong>
            </span>
            {scheduleData.server_time_wib && (
              <span>• Jam server: {scheduleData.server_time_wib} WIB</span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => fetchSchedule({ silent: false })}
            disabled={loading || refreshing}
            className="btn btn-secondary btn-sm"
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Memperbarui...' : 'Refresh'}</span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={handleSimulateWebhook}
                disabled={simulating}
                className="btn btn-secondary btn-sm"
                title="Kirim contoh payload jadwal dari ONE GA untuk demo/uji coba"
              >
                <Play size={14} />
                <span>{simulating ? 'Mensimulasikan...' : 'Simulasi Webhook'}</span>
              </button>

              {summary.demo_total_count > 0 && (
                <button
                  type="button"
                  onClick={handleClearDemoData}
                  disabled={clearingDemo}
                  className="btn btn-secondary btn-sm"
                  style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                >
                  <Trash2 size={14} />
                  <span>{clearingDemo ? 'Menghapus...' : 'Hapus Data Demo'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsWebhookModalOpen(true)}
                className="btn btn-primary btn-sm"
              >
                <Webhook size={14} />
                <span>Panduan Webhook ONE GA</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback / Demo Mode Notice */}
      {demoNotice && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 8,
            background: demoNotice.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${demoNotice.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
            color: demoNotice.type === 'error' ? '#991b1b' : '#166534',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            fontSize: '0.8125rem',
            fontWeight: 500,
          }}
        >
          <span>{demoNotice.text}</span>
          <button
            type="button"
            onClick={() => setDemoNotice(null)}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {isAdmin && summary.demo_count > 0 && !demoNotice && (
        <div
          style={{
            padding: '9px 14px',
            borderRadius: 8,
            background: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.8125rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span>
            Sedang menampilkan <strong>{summary.demo_count} jadwal simulasi demo</strong>. Data ini juga otomatis terlihat di akun Security dan dapat dihapus kapan saja setelah selesai demo.
          </span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
          gap: 14,
        }}
      >
        <div className="glass-card" style={{ padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
              Sedang Dipakai Sekarang
            </span>
            <DoorOpen size={17} color="#047857" />
          </div>
          <div style={{ fontSize: '1.625rem', fontWeight: 700, color: '#047857', lineHeight: 1.2 }}>
            {summary.occupied_now}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>
            dari {summary.total_rooms} ruangan terdaftar
          </div>
        </div>

        <div className="glass-card" style={{ padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
              Total Agenda ({scheduleData.is_today ? 'Hari Ini' : selectedDate})
            </span>
            <Calendar size={17} color="#0f172a" />
          </div>
          <div style={{ fontSize: '1.625rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
            {summary.total_bookings}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>
            {summary.approved_count} disetujui • {summary.pending_count} menunggu
          </div>
        </div>

        <div className="glass-card" style={{ padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
              Rapat Eksternal
            </span>
            <Users size={17} color="#047857" />
          </div>
          <div style={{ fontSize: '1.625rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
            {summary.external_count}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>
            Tamu/pihak luar berpotensi masuk
          </div>
        </div>

        <div className="glass-card" style={{ padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
              Rapat Internal
            </span>
            <Building2 size={17} color="#d97706" />
          </div>
          <div style={{ fontSize: '1.625rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
            {summary.internal_count}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>
            Agenda antar divisi internal
          </div>
        </div>
      </div>

      {/* Filter & View Mode Bar */}
      <div className="glass-card" style={{ padding: '16px 18px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))',
            gap: 12,
            alignItems: 'end',
          }}
        >
          <div>
            <label className="form-label">Tanggal</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="date"
                className="form-input"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
              {!scheduleData.is_today && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(getTodayWibDate())}
                  className="btn btn-secondary btn-sm"
                  title="Kembali ke hari ini"
                >
                  Hari Ini
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="form-label">Ruangan Rapat (Lantai)</label>
            <select
              className="form-select"
              value={selectedFloor}
              onChange={(e) => setSelectedFloor(e.target.value)}
            >
              <option value="all">Semua Lantai</option>
              {(availableFloors || []).map((fl) => (
                <option key={fl} value={fl}>
                  {fl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Status / Jenis Rapat</label>
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Semua Jadwal</option>
              <option value="ongoing">Sedang Berlangsung Sekarang</option>
              <option value="approved">Disetujui</option>
              <option value="pending">Menunggu</option>
              <option value="external">Rapat Eksternal</option>
              <option value="internal">Rapat Internal</option>
            </select>
          </div>

          <div>
            <label className="form-label">Cari Ruangan / Divisi / PIC</label>
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 11,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#94a3b8',
                }}
              />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: 34 }}
                placeholder="Cari ruangan, divisi, agenda, PIC..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid #f1f5f9',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: '0.75rem' }}>
            <span style={{ fontWeight: 600, color: '#0f172a' }}>
              {formatReadableDate(selectedDate)}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#475569' }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: '#16a34a', display: 'inline-block' }} />
              Rapat Eksternal
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#475569' }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: '#eab308', display: 'inline-block' }} />
              Rapat Internal
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {(selectedFloor !== 'all' || statusFilter !== 'all' || search.trim() !== '' || !scheduleData.is_today) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="btn btn-secondary btn-sm"
                style={{ color: '#dc2626', borderColor: '#fca5a5' }}
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            )}

            <div
              style={{
                display: 'inline-flex',
                background: '#f1f5f9',
                padding: 3,
                borderRadius: 8,
                gap: 3,
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 11px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: viewMode === 'cards' ? '#ffffff' : 'transparent',
                  color: viewMode === 'cards' ? '#047857' : '#64748b',
                  boxShadow: viewMode === 'cards' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                <LayoutGrid size={14} />
                <span>Per Ruangan</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 11px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: viewMode === 'matrix' ? '#ffffff' : 'transparent',
                  color: viewMode === 'matrix' ? '#047857' : '#64748b',
                  boxShadow: viewMode === 'matrix' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                <Columns size={14} />
                <span>Kolom Jadwal</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 8,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: '0.875rem',
          }}
        >
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="glass-card" style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
          Memuat jadwal ruang rapat...
        </div>
      ) : rooms.length === 0 ? (
        <div className="glass-card" style={{ padding: '44px 24px', textAlign: 'center' }}>
          <DoorOpen size={36} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
          <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a', marginBottom: 6 }}>
            Belum Ada Jadwal Ruang Rapat untuk Tanggal Ini
          </div>
          <p style={{ color: '#64748b', fontSize: '0.875rem', maxWidth: 520, margin: '0 auto' }}>
            Data ruang rapat akan otomatis muncul di halaman ini setelah sistem <strong>ONE GA</strong> mengirimkan jadwal melalui webhook. Petugas tidak perlu mengisi data secara manual.
          </p>
          {isAdmin && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
              <button
                type="button"
                onClick={handleSimulateWebhook}
                disabled={simulating}
                className="btn btn-primary btn-sm"
              >
                <Play size={14} />
                <span>{simulating ? 'Mensimulasikan...' : 'Jalankan Simulasi Webhook (Demo)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsWebhookModalOpen(true)}
                className="btn btn-secondary btn-sm"
              >
                <Webhook size={14} />
                <span>Lihat Endpoint &amp; Format Webhook ONE GA</span>
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        /* VIEW 1: PER-ROOM MONITORING CARDS */
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
            gap: 16,
          }}
        >
          {rooms.map((room) => {
            const activeMeeting = room.current_booking;
            const nextMeeting = room.next_booking;
            const featured = activeMeeting || nextMeeting || room.bookings[0];
            const isOccupiedNow = room.room_status === 'sedang_dipakai' && activeMeeting;

            return (
              <div
                key={`${room.room_name}-${room.floor}`}
                className="glass-card"
                style={{
                  padding: 0,
                  overflow: 'hidden',
                  border: isOccupiedNow ? '1.5px solid #047857' : '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {/* Room Header */}
                <div
                  style={{
                    padding: '14px 16px',
                    background: isOccupiedNow ? '#f0fdf4' : '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>
                      {room.room_name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span>{room.floor || '-'}</span>
                      {room.room_capacity ? <span>• Kapasitas {room.room_capacity} orang</span> : null}
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: '0.6875rem',
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: 9999,
                      flexShrink: 0,
                      background: isOccupiedNow ? '#047857' : '#e2e8f0',
                      color: isOccupiedNow ? '#ffffff' : '#334155',
                    }}
                  >
                    {isOccupiedNow ? 'Sedang Dipakai' : `${room.bookings.length} Agenda`}
                  </span>
                </div>

                {/* Room Bookings List */}
                <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                  {room.bookings.map((bk) => {
                    const typeStyle = getMeetingTypeBadgeStyle(bk.meeting_type);
                    const statusStyle = getBookingStatusBadge(bk.status, bk.is_ongoing_now);

                    return (
                      <div
                        key={bk.id}
                        style={{
                          padding: '12px 13px',
                          borderRadius: 8,
                          background: bk.is_ongoing_now ? typeStyle.cardBg : '#ffffff',
                          border: `1px solid ${bk.is_ongoing_now ? typeStyle.cardBorder : '#e2e8f0'}`,
                          borderLeft: `4px solid ${typeStyle.text}`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a', lineHeight: 1.35 }}>
                            {bk.title}
                          </div>
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: 9999,
                              background: statusStyle.bg,
                              color: statusStyle.text,
                              border: `1px solid ${statusStyle.border}`,
                              flexShrink: 0,
                            }}
                          >
                            {statusStyle.label}
                          </span>
                        </div>

                        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#047857', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Clock size={13} />
                          <span>{bk.time_range} WIB</span>
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              padding: '1px 7px',
                              borderRadius: 4,
                              background: typeStyle.bg,
                              color: typeStyle.text,
                              border: `1px solid ${typeStyle.border}`,
                              fontWeight: 600,
                            }}
                          >
                            {typeStyle.label}
                          </span>
                        </div>

                        <div style={{ fontSize: '0.8125rem', color: '#334155', fontWeight: 600, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                          <Building2 size={14} style={{ marginTop: 2, flexShrink: 0, color: '#64748b' }} />
                          <span>{bk.division || '-'}</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: '0.75rem', color: '#475569', marginTop: 2 }}>
                          {bk.participants_count ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Users size={13} color="#64748b" />
                              Peserta: <strong>{bk.participants_count}</strong>
                            </span>
                          ) : null}

                          {(bk.pic_name || bk.pic_phone) && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <UserCheck size={13} color="#64748b" />
                              PIC:{' '}
                              <strong>
                                {[bk.pic_name, bk.pic_phone].filter(Boolean).join(' • ')}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {!featured && (
                    <div style={{ color: '#94a3b8', fontSize: '0.8125rem' }}>
                      Ruangan tersedia (tidak ada jadwal).
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* VIEW 2: KOLOM JADWAL ALA ONE GA */
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto', width: '100%' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${rooms.length}, minmax(240px, 1fr))`,
                minWidth: rooms.length * 240,
              }}
            >
              {rooms.map((room, idx) => (
                <div
                  key={`${room.room_name}-${room.floor}`}
                  style={{
                    borderRight: idx < rooms.length - 1 ? '1px solid #e2e8f0' : 'none',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  {/* Column Header */}
                  <div
                    style={{
                      padding: '14px 14px',
                      background: '#f8fafc',
                      borderBottom: '1px solid #e2e8f0',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#0f172a' }}>
                      {room.room_name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 3 }}>
                      {room.floor || '-'}
                      {room.room_capacity ? ` • Kapasitas ${room.room_capacity} orang` : ''}
                    </div>
                  </div>

                  {/* Column Agendas */}
                  <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, flex: 1, background: '#ffffff' }}>
                    {room.bookings.map((bk) => {
                      const typeStyle = getMeetingTypeBadgeStyle(bk.meeting_type);
                      const statusStyle = getBookingStatusBadge(bk.status, bk.is_ongoing_now);

                      return (
                        <div
                          key={bk.id}
                          style={{
                            padding: '12px 12px',
                            borderRadius: 8,
                            background: typeStyle.cardBg,
                            border: `1px solid ${typeStyle.cardBorder}`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: '#0f172a', lineHeight: 1.35 }}>
                            {bk.title}
                          </div>
                          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155' }}>
                            {bk.time_range}
                          </div>
                          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#334155' }}>
                            {bk.division || '-'}
                          </div>
                          {bk.participants_count ? (
                            <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                              Peserta <strong>{bk.participants_count}</strong>
                            </div>
                          ) : null}
                          {(bk.pic_name || bk.pic_phone) && (
                            <div style={{ fontSize: '0.75rem', color: '#475569', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Phone size={11} />
                              <span>PIC {[bk.pic_name, bk.pic_phone].filter(Boolean).join(' ')}</span>
                            </div>
                          )}

                          <div style={{ marginTop: 4 }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: '0.6875rem',
                                fontWeight: 600,
                                padding: '2px 8px',
                                borderRadius: 9999,
                                background: statusStyle.bg,
                                color: statusStyle.text,
                                border: `1px solid ${statusStyle.border}`,
                              }}
                            >
                              <CheckCircle2 size={11} />
                              {statusStyle.label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Admin-only Webhook Documentation Modal */}
      {isAdmin && isWebhookModalOpen && (
        <div className="modal-overlay" onClick={() => setIsWebhookModalOpen(false)}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 680, width: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
          >
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: '1.0625rem', fontWeight: 700, color: '#0f172a' }}>
                  Panduan Integrasi Webhook ONE GA
                </h3>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                  Berikan detail endpoint ini ke tim pengembang ONE GA agar jadwal ruang rapat otomatis masuk ke aplikasi Buku Tamu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsWebhookModalOpen(false)}
                className="btn btn-secondary btn-sm"
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Endpoint Webhook (POST)
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '10px 12px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    fontSize: '0.8125rem',
                    fontFamily: 'monospace',
                    wordBreak: 'break-all',
                  }}
                >
                  <span>POST {webhookEndpointUrl}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('url', webhookEndpointUrl)}
                    className="btn btn-secondary btn-sm"
                    style={{ flexShrink: 0 }}
                  >
                    {copiedField === 'url' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedField === 'url' ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
              </div>

              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: scheduleData.webhook_secret_configured ? '#f0fdf4' : '#fffbeb',
                  border: `1px solid ${scheduleData.webhook_secret_configured ? '#bbf7d0' : '#fde68a'}`,
                  fontSize: '0.8125rem',
                  color: '#334155',
                }}
              >
                <strong>Keamanan Header:</strong>{' '}
                {scheduleData.webhook_secret_configured
                  ? 'ONE_GA_WEBHOOK_SECRET aktif di server. Tim ONE GA wajib menyertakan header X-Webhook-Secret atau Authorization: Bearer <secret>.'
                  : 'ONE_GA_WEBHOOK_SECRET belum diisi di environment server (.env / Vercel). Disarankan mengisi ONE_GA_WEBHOOK_SECRET agar hanya ONE GA yang dapat mengirim data.'}
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                    Contoh Payload JSON (Sinkronisasi Harian dari ONE GA)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('payload', sampleBatchPayload)}
                    className="btn btn-secondary btn-sm"
                  >
                    {copiedField === 'payload' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedField === 'payload' ? 'Tersalin' : 'Salin JSON'}</span>
                  </button>
                </div>
                <pre
                  style={{
                    background: '#0f172a',
                    color: '#e2e8f0',
                    padding: 14,
                    borderRadius: 8,
                    fontSize: '0.75rem',
                    overflowX: 'auto',
                    lineHeight: 1.5,
                  }}
                >
                  {sampleBatchPayload}
                </pre>
                <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 6 }}>
                  Mendukung juga event satuan: <code>booking.created</code>, <code>booking.updated</code>, <code>booking.approved</code>, <code>booking.cancelled</code>, dan <code>booking.deleted</code> berdasarkan <code>external_id</code>.
                </p>
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                onClick={handleSimulateWebhook}
                disabled={simulating}
                className="btn btn-primary"
              >
                <Play size={14} />
                <span>{simulating ? 'Mensimulasikan...' : 'Uji Coba Simulasi Webhook Sekarang'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsWebhookModalOpen(false)}
                className="btn btn-secondary"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingRoomsPage;
