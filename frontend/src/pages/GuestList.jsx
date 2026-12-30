import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAutoRefresh, notifyLiveDataChange } from '../hooks/useAutoRefresh';
import { readFastCache, writeFastCache, removeFastCache } from '../utils/fastCache';
import { getWibDateString } from '../utils/dateTime';
import StatusBadge from '../components/StatusBadge';
import ImageModal from '../components/ImageModal';
import ConfirmationDialog from '../components/ConfirmationDialog';
import VendorItemsSelect from '../components/VendorItemsSelect';
import CustomSelect from '../components/CustomSelect';
import { loadGuestDocumentForPreview } from '../utils/documentHelper';
import {
  Users,
  Search,
  Eye,
  CheckCircle,
  LogIn,
  LogOut,
  Trash2,
  Calendar,
  GraduationCap,
  CreditCard,
  User,
  Tag,
  Clock,
  RotateCcw,
  X,
  Building2,
  FileText,
  Wrench,
  Package,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

const CARD_OPTIONS = Array.from({ length: 50 }, (_, i) => String(i + 1).padStart(3, '0'));

const GuestList = () => {
  const { isAdmin, isSecurity } = useAuth();
  const canDeleteGuests = isAdmin || isSecurity;
  const [searchParams, setSearchParams] = useSearchParams();
  const [initialGuestCache] = useState(() => {
    const hasFilter =
      Boolean(searchParams.get('search')) ||
      (Boolean(searchParams.get('status')) && searchParams.get('status') !== 'all') ||
      (Boolean(searchParams.get('category')) && searchParams.get('category') !== 'all') ||
      (Boolean(searchParams.get('floor')) && searchParams.get('floor') !== 'all') ||
      Boolean(searchParams.get('date')) ||
      Boolean(searchParams.get('period'));
    return hasFilter ? null : readFastCache('guests_default_p1');
  });
  const initialSilentFetchRef = useRef(Boolean(initialGuestCache));
  const [guests, setGuests] = useState(() => initialGuestCache?.guests || []);
  const [loading, setLoading] = useState(() => !initialGuestCache);
  const [errorMessage, setErrorMessage] = useState('');
  const [pagination, setPagination] = useState(
    () =>
      initialGuestCache?.pagination || {
        current_page: 1,
        last_page: 1,
        total: 0,
        from: 0,
        to: 0,
      }
  );

  // Filters initialized from URL query params (if any)
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [status, setStatus] = useState(() => searchParams.get('status') || 'all');
  const [category, setCategory] = useState(() => searchParams.get('category') || 'all'); // 'all', 'tamu', 'magang'
  const [floor, setFloor] = useState(() => searchParams.get('floor') || 'all');
  const [date, setDate] = useState(() => searchParams.get('date') || '');
  const [period, setPeriod] = useState(() => searchParams.get('period') || '');

  // Selected Detail Modal
  const [selectedGuest, setSelectedGuest] = useState(null);
  const [photoModal, setPhotoModal] = useState({
    isOpen: false,
    src: '',
    title: '',
    isPdf: undefined,
    externalUrl: '',
    downloadName: '',
    revokeOnClose: false,
  });
  const [docLoading, setDocLoading] = useState(false);

  const handleClosePhotoModal = () => {
    if (photoModal.revokeOnClose && photoModal.src?.startsWith('blob:')) {
      URL.revokeObjectURL(photoModal.src);
    }
    setPhotoModal({
      isOpen: false,
      src: '',
      title: '',
      isPdf: undefined,
      externalUrl: '',
      downloadName: '',
      revokeOnClose: false,
    });
  };

  const handleOpenWorkOrderDoc = async (guest) => {
    if (!guest) return;
    setDocLoading(true);
    try {
      const doc = await loadGuestDocumentForPreview(guest);
      if (doc?.src) {
        setPhotoModal({
          isOpen: true,
          src: doc.src,
          title: doc.title,
          isPdf: doc.isPdf,
          externalUrl: doc.externalUrl,
          downloadName: doc.downloadName,
          revokeOnClose: doc.revokeOnClose,
        });
      }
    } finally {
      setDocLoading(false);
    }
  };

  // Action dialogs
  const [actionConfirm, setActionConfirm] = useState({
    isOpen: false,
    type: '',
    guest: null,
    title: '',
    message: '',
    notes: '',
    guestNotes: '',
    depositId: true,
    cardNumber: '',
    destinationFloor: 'Lantai 11',
    itemsBroughtOut: '',
    identityType: 'KTP',
    identityNumber: '',
  });
  const [actionLoading, setActionLoading] = useState(false);
  const [activeCardsData, setActiveCardsData] = useState(
    () => readFastCache('active_cards') || { occupied: [], details: {} }
  );

  // Bulk delete selection state (admin only)
  const [selectedGuestIds, setSelectedGuestIds] = useState([]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState(null);
  const selectAllCheckboxRef = useRef(null);

  const fetchActiveCards = async () => {
    try {
      const res = await api.get('/active-cards');
      const nextCards = res.data || { occupied: [], details: {} };
      setActiveCardsData(nextCards);
      writeFastCache('active_cards', nextCards);
    } catch (err) {
      console.error('Gagal memuat status kartu aktif:', err);
    }
  };

  useEffect(() => {
    fetchActiveCards();
  }, []);

  // Synchronize state when URL query params change
  useEffect(() => {
    const qCategory = searchParams.get('category');
    if (qCategory !== null && qCategory !== category) {
      setCategory(qCategory);
    }
    const qStatus = searchParams.get('status');
    if (qStatus !== null && qStatus !== status) {
      setStatus(qStatus);
    }
    const qDate = searchParams.get('date');
    if (qDate !== null && qDate !== date) {
      setDate(qDate);
    }
    const qFloor = searchParams.get('floor');
    if (qFloor !== null && qFloor !== floor) {
      setFloor(qFloor);
    }
    const qSearch = searchParams.get('search');
    if (qSearch !== null && qSearch !== search) {
      setSearch(qSearch);
    }
    const qPeriod = searchParams.get('period');
    if (qPeriod !== null && qPeriod !== period) {
      setPeriod(qPeriod);
    }
  }, [searchParams]);

  const fetchGuests = async (page = 1, { silent = false } = {}) => {
    try {
      if (!silent) {
        setLoading(true);
        setErrorMessage('');
      }
      const params = {
        page,
        per_page: 10,
        search: search || undefined,
        status: status !== 'all' ? status : undefined,
        category: category !== 'all' ? category : undefined,
        floor: floor !== 'all' ? floor : undefined,
        date: date || undefined,
        period: period || undefined,
        _ts: Date.now(),
      };
      const res = await api.get('/guests', { params });
      const rows = res.data.data || [];
      const nextPagination = {
        current_page: res.data.current_page || 1,
        last_page: res.data.last_page || 1,
        total: res.data.total ?? rows.length,
        from: res.data.from ?? (rows.length > 0 ? 1 : 0),
        to: res.data.to ?? rows.length,
      };
      setGuests(rows);
      setPagination(nextPagination);
      if (
        page === 1 &&
        !search &&
        status === 'all' &&
        category === 'all' &&
        floor === 'all' &&
        !date &&
        !period
      ) {
        writeFastCache('guests_default_p1', { guests: rows, pagination: nextPagination });
      }
    } catch (err) {
      console.error("Gagal memuat daftar tamu:", err);
      if (!silent) {
        setErrorMessage(err.response?.data?.message || err.message || 'Gagal memuat data tamu dari server.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setSelectedGuestIds([]);
    if (initialSilentFetchRef.current) {
      initialSilentFetchRef.current = false;
      fetchGuests(1, { silent: true });
    } else {
      fetchGuests(1);
    }
  }, [search, status, category, floor, date, period]);

  const visibleGuestIds = guests.map((g) => g.id);
  const selectedVisibleCount = visibleGuestIds.filter((id) => selectedGuestIds.includes(id)).length;
  const isAllVisibleSelected = visibleGuestIds.length > 0 && selectedVisibleCount === visibleGuestIds.length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleGuestIds.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isSomeVisibleSelected;
    }
  }, [isSomeVisibleSelected]);

  const handlePageChange = (targetPage) => {
    setSelectedGuestIds([]);
    fetchGuests(targetPage);
  };

  const handleToggleSelectAll = () => {
    if (!canDeleteGuests || visibleGuestIds.length === 0) return;
    if (isAllVisibleSelected) {
      setSelectedGuestIds([]);
    } else {
      setSelectedGuestIds(visibleGuestIds);
    }
  };

  const handleToggleSelectRow = (guestId) => {
    if (!canDeleteGuests) return;
    setSelectedGuestIds((prev) =>
      prev.includes(guestId) ? prev.filter((id) => id !== guestId) : [...prev, guestId]
    );
  };

  const handleBulkDelete = async () => {
    if (!canDeleteGuests || selectedGuestIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const deletingAllOnLastPage =
        selectedVisibleCount >= guests.length && pagination.current_page > 1;
      const res = await api.post('/guests/bulk-delete', { ids: selectedGuestIds }, { timeout: 60000 });
      const nextPage = deletingAllOnLastPage ? pagination.current_page - 1 : pagination.current_page;

      setIsBulkDeleteOpen(false);
      setSelectedGuestIds([]);
      setGuests((prev) => prev.filter((g) => !selectedGuestIds.includes(g.id)));
      removeFastCache('guests_default_p1');
      removeFastCache('dashboard');
      removeFastCache('active_cards');
      fetchGuests(nextPage, { silent: true });
      fetchActiveCards();
      notifyLiveDataChange('guests');

      setFeedbackNotice({
        type: 'success',
        text: res.data?.message || 'Data tamu terpilih berhasil dihapus permanen.',
      });
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        (err.code === 'ECONNABORTED'
          ? 'Permintaan memakan waktu terlalu lama (timeout). Silakan coba lagi.'
          : 'Gagal menghapus data tamu yang dipilih.');
      setIsBulkDeleteOpen(false);
      setFeedbackNotice({ type: 'error', text: errMsg });
    } finally {
      setBulkDeleting(false);
    }
  };

  useAutoRefresh(
    () =>
      Promise.all([
        fetchGuests(pagination.current_page, { silent: true }),
        fetchActiveCards(),
      ]),
    {
      intervalMs: 2500,
      enabled: !actionConfirm.isOpen && !selectedGuest && !photoModal.isOpen && !isBulkDeleteOpen && !bulkDeleting,
    }
  );

  const handleViewDetail = async (guestId) => {
    try {
      const res = await api.get(`/guests/${guestId}`);
      setSelectedGuest(res.data);
      setEditingCard({ isEditing: false, cardNumber: res.data.card_number || '' });
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenAction = (type, guest) => {
    const isMagang = guest.category === 'magang';
    const isVendor = guest.category === 'vendor';
    const labelUser = isMagang ? 'Anak Magang' : (isVendor ? 'Vendor' : 'Tamu');
    const rawFloor = String(guest.destination_floor || '').trim();
    const defaultFloor =
      rawFloor && rawFloor !== '-' && rawFloor !== 'Belum Ditentukan' && rawFloor !== 'Lantai Penempatan'
        ? rawFloor
        : 'Lantai 11';
    const initialCard = guest.card_number || '';
    const defaultIdType = guest.identity_type || (isMagang ? 'ID Card' : 'KTP');
    const defaultIdNumber = guest.identity_number && guest.identity_number !== '-' ? guest.identity_number : '';

    if (type === 'verify') {
      if (!isSecurity) return;
      setActionConfirm({
        isOpen: true,
        type: 'verify',
        guest,
        title: `Verifikasi & Check-In ${labelUser}: ${guest.name}`,
        message: `Verifikasi kedatangan dan otomatis check-in ${labelUser.toLowerCase()} ${guest.name} dari ${guest.institution} (status langsung menjadi Sedang Berkunjung). Petugas security lantai 11 memvalidasi lantai tujuan dan menginput nomor kartu akses fisik yang diberikan.`,
        notes: 'Disimpan di loker security.',
        guestNotes: guest.notes || '',
        depositId: true,
        cardNumber: initialCard,
        destinationFloor: defaultFloor,
        itemsBroughtOut: guest.items_brought_out || '',
        identityType: defaultIdType,
        identityNumber: defaultIdNumber,
      });
    } else if (type === 'checkin') {
      if (!isSecurity) return;
      setActionConfirm({
        isOpen: true,
        type: 'checkin',
        guest,
        title: `Check-In ${labelUser}: ${guest.name}`,
        message: `Tandai ${labelUser.toLowerCase()} sebagai "Sedang Berkunjung" di area gedung?`,
        notes: 'Disimpan di loker security.',
        guestNotes: guest.notes || '',
        depositId: true,
        cardNumber: initialCard,
        destinationFloor: defaultFloor,
        itemsBroughtOut: guest.items_brought_out || '',
        identityType: defaultIdType,
        identityNumber: defaultIdNumber,
      });
    } else if (type === 'checkout') {
      if (!isSecurity) return;
      setActionConfirm({
        isOpen: true,
        type: 'checkout',
        guest,
        title: `Check-Out ${labelUser}: ${guest.name}`,
        message: `Konfirmasi bahwa ${labelUser.toLowerCase()} ${guest.name} (${guest.institution}) telah selesai berkunjung dan keluar dari gedung. Kartu akses dikembalikan dan identitas otomatis dicatat kembali.`,
        notes: '',
        guestNotes: '',
        depositId: false,
        cardNumber: guest.card_number || '',
        destinationFloor: defaultFloor,
        itemsBroughtOut: guest.items_brought_out || '',
      });
    } else if (type === 'delete') {
      setActionConfirm({
        isOpen: true,
        type: 'delete',
        guest,
        title: `Hapus Data ${labelUser}: ${guest.name}`,
        message: `Data registrasi ${labelUser.toLowerCase()} ini akan dihapus secara permanen dari sistem database.`,
        notes: '',
        guestNotes: '',
        depositId: false,
        cardNumber: guest.card_number || '',
        destinationFloor: defaultFloor,
        itemsBroughtOut: '',
      });
    }
  };

  const handleConfirmAction = async () => {
    const {
      type,
      guest,
      depositId,
      notes,
      guestNotes,
      cardNumber,
      destinationFloor,
      itemsBroughtOut,
      identityType,
      identityNumber,
    } = actionConfirm;
    if (!guest) return;
    setActionLoading(true);

    try {
      if (type === 'verify') {
      if (!isSecurity) return;
        if (!String(cardNumber || '').trim()) {
          setActionLoading(false);
          alert('Silakan masukkan nomor kartu akses fisik yang akan diberikan kepada tamu.');
          return;
        }
        await api.post(`/guests/${guest.id}/verify`, {
          status: 'Sedang Berkunjung',
          deposit_id: depositId,
          notes: guestNotes || undefined,
          card_number: cardNumber || undefined,
          destination_floor: destinationFloor || undefined,
          identity_type: identityType || undefined,
        });
      } else if (type === 'checkin') {
      if (!isSecurity) return;
        await api.post(`/guests/${guest.id}/checkin`, {
          deposit_id: depositId,
          notes: guestNotes || undefined,
          card_number: cardNumber || undefined,
          destination_floor: destinationFloor || undefined,
          identity_type: identityType || undefined,
        });
      } else if (type === 'checkout') {
      if (!isSecurity) return;
        if (guest.category === 'vendor' && !String(itemsBroughtOut || '').trim()) {
          setActionLoading(false);
          alert('Untuk tamu vendor, form barang bawaan keluar wajib diisi agar perbandingan barang masuk dan keluar tercatat.');
          return;
        }
        await api.post(`/guests/${guest.id}/checkout`, {
          items_brought_out: itemsBroughtOut || undefined,
        });
      } else if (type === 'delete') {
        await api.delete(`/guests/${guest.id}`);
      }

      if (type === 'delete') {
        setGuests((prev) => prev.filter((g) => g.id !== guest.id));
      } else {
        const nextStatus = type === 'checkout' ? 'Sudah Keluar' : 'Sedang Berkunjung';
        setGuests((prev) =>
          prev.map((g) =>
            g.id === guest.id
              ? {
                  ...g,
                  status: nextStatus,
                  card_number: cardNumber || g.card_number,
                  destination_floor: destinationFloor || g.destination_floor,
                  items_brought_out: itemsBroughtOut || g.items_brought_out,
                }
              : g
          )
        );
      }
      removeFastCache('guests_default_p1');
      removeFastCache('dashboard');
      removeFastCache('active_cards');
      setActionConfirm({
        isOpen: false,
        type: '',
        guest: null,
        title: '',
        message: '',
        cardNumber: '',
        destinationFloor: 'Lantai 11',
        itemsBroughtOut: '',
        identityType: 'KTP',
        identityNumber: '',
      });
      if (selectedGuest && selectedGuest.id === guest.id) {
        if (type === 'delete') setSelectedGuest(null);
        else handleViewDetail(guest.id);
      }
      const nextPage =
        type === 'delete' && guests.length <= 1 && pagination.current_page > 1
          ? pagination.current_page - 1
          : pagination.current_page;
      fetchGuests(nextPage, { silent: true });
      fetchActiveCards();
      notifyLiveDataChange('guests');
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengeksekusi aksi.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div>
      {/* Page Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16,
        marginBottom: 24
      }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.625rem', fontWeight: 700, color: '#0f172a' }}>
            Buku Tamu Gedung Holding
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Pendataan, Verifikasi Identitas, dan Monitoring Tamu Berkunjung
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={() => {
              setSearch('');
              setStatus('all');
              setFloor('all');
              setDate(getWibDateString());
            }}
            className="btn btn-secondary btn-sm"
          >
            <Calendar size={14} />
            <span>Tamu Hari Ini Saja</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-card" style={{ padding: '16px 20px', marginBottom: 20 }}>
        {/* Search Box on top so it never breaks grid columns on narrow screens */}
        <div style={{ position: 'relative', marginBottom: 12 }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: 38 }}
            placeholder="Cari nama, instansi/kampus, no. kartu, NIK, keperluan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 12 }}>

          {/* Category Filter */}
          <div>
            <CustomSelect
              value={category}
              onChange={(val) => setCategory(val)}
              controlStyle={{
                fontWeight: 600,
                color: category === 'magang' ? '#7e22ce' : (category === 'vendor' ? '#a16207' : (category === 'tamu' ? '#047857' : undefined)),
                background: category === 'magang' ? '#faf5ff' : (category === 'vendor' ? '#fefce8' : (category === 'tamu' ? '#f0fdf4' : '#ffffff')),
              }}
              options={[
                { value: 'all', label: 'Semua Kategori' },
                { value: 'tamu', label: 'Tamu Umum' },
                { value: 'magang', label: 'Anak Magang / PKL' },
                { value: 'vendor', label: 'Vendor / Kontraktor' },
              ]}
            />
          </div>

          {/* Status Filter */}
          <div>
            <CustomSelect
              value={status}
              onChange={(val) => setStatus(val)}
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'Menunggu Verifikasi', label: 'Menunggu Verifikasi' },
                { value: 'Terverifikasi', label: 'Terverifikasi' },
                { value: 'Sedang Berkunjung', label: 'Sedang Berkunjung' },
                { value: 'Sudah Keluar', label: 'Sudah Keluar' },
                { value: 'Dibatalkan', label: 'Dibatalkan' },
              ]}
            />
          </div>

          {/* Floor Filter */}
          <div>
            <CustomSelect
              value={floor}
              onChange={(val) => setFloor(val)}
              options={[
                { value: 'all', label: 'Semua Lantai' },
                { value: 'Lantai 11', label: 'Lantai 11' },
                { value: 'Lantai 15', label: 'Lantai 15' },
                { value: 'Lantai 16', label: 'Lantai 16' },
              ]}
            />
          </div>

          {/* Date Filter */}
          <div>
            <input
              type="date"
              className="form-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Active Filter Indicator */}
      {(category !== 'all' || status !== 'all' || floor !== 'all' || date || period || search) && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          padding: '8px 14px',
          marginBottom: 16
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: '0.8125rem' }}>
            <span style={{ fontWeight: 600, color: '#64748b' }}>Filter Aktif:</span>
            {category !== 'all' && (
              <span style={{
                background: category === 'magang' ? '#faf5ff' : (category === 'vendor' ? '#fefce8' : '#f0fdf4'),
                color: category === 'magang' ? '#7e22ce' : (category === 'vendor' ? '#a16207' : '#047857'),
                border: `1px solid ${category === 'magang' ? '#ddd6fe' : (category === 'vendor' ? '#fde68a' : '#bbf7d0')}`,
                padding: '2px 8px',
                borderRadius: 4,
                fontWeight: 600
              }}>
                {category === 'magang' ? 'Anak Magang / PKL' : (category === 'vendor' ? 'Vendor / Kontraktor' : 'Tamu Umum')}
              </span>
            )}
            {status !== 'all' && (
              <span style={{
                background: '#eff6ff',
                color: '#1d4ed8',
                border: '1px solid #bfdbfe',
                padding: '2px 8px',
                borderRadius: 4,
                fontWeight: 600
              }}>
                Status: {status}
              </span>
            )}
            {date && (
              <span style={{
                background: '#fef3c7',
                color: '#b45309',
                border: '1px solid #fde68a',
                padding: '2px 8px',
                borderRadius: 4,
                fontWeight: 600
              }}>
                Tanggal: {new Date(date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            )}
            {period === 'this_month' && (
              <span style={{
                background: '#f3e8ff',
                color: '#6b21a8',
                border: '1px solid #e9d5ff',
                padding: '2px 8px',
                borderRadius: 4,
                fontWeight: 600
              }}>
                Periode: Bulan Ini
              </span>
            )}
            {floor !== 'all' && (
              <span style={{
                background: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                padding: '2px 8px',
                borderRadius: 4,
                fontWeight: 600
              }}>
                {floor}
              </span>
            )}
            {search && (
              <span style={{
                background: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                padding: '2px 8px',
                borderRadius: 4,
                fontWeight: 600
              }}>
                Pencarian: "{search}"
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatus('all');
              setCategory('all');
              setFloor('all');
              setDate('');
              setPeriod('');
              setSearchParams({});
            }}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.75rem', padding: '3px 10px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <RotateCcw size={12} />
            <span>Reset Filter</span>
          </button>
        </div>
      )}

      {/* Feedback Notification */}
      {feedbackNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            marginBottom: 12,
            borderRadius: 10,
            fontSize: '0.875rem',
            background: feedbackNotice.type === 'success' ? '#ecfdf5' : '#fef2f2',
            color: feedbackNotice.type === 'success' ? '#047857' : '#dc2626',
            border: `1px solid ${feedbackNotice.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            {feedbackNotice.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
            <span>{feedbackNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit', padding: 2 }}
            aria-label="Tutup notifikasi"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Bulk Action Bar (Admin & Security) */}
      {canDeleteGuests && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 16px',
            marginBottom: 12,
            borderRadius: 10,
            background: selectedGuestIds.length > 0 ? '#fef2f2' : '#ffffff',
            border: `1px solid ${selectedGuestIds.length > 0 ? '#fecaca' : '#e2e8f0'}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.8125rem',
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 6,
                background: selectedGuestIds.length > 0 ? '#fee2e2' : '#f1f5f9',
                color: selectedGuestIds.length > 0 ? '#b91c1c' : '#475569',
              }}
            >
              {selectedGuestIds.length} Data Dipilih
            </span>
            {selectedGuestIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedGuestIds([])}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem' }}
              >
                Batalkan Pilihan
              </button>
            ) : (
              <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                Centang data tamu pada tabel untuk menghapus beberapa sekaligus.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsBulkDeleteOpen(true)}
            disabled={selectedGuestIds.length === 0 || bulkDeleting}
            className="btn btn-danger btn-sm"
            style={{
              opacity: selectedGuestIds.length === 0 || bulkDeleting ? 0.5 : 1,
              cursor: selectedGuestIds.length === 0 || bulkDeleting ? 'not-allowed' : 'pointer',
            }}
          >
            <Trash2 size={14} />
            <span>
              Hapus Terpilih
              {selectedGuestIds.length > 0 ? ` (${selectedGuestIds.length})` : ''}
            </span>
          </button>
        </div>
      )}

      {/* Main Table */}
      <div className="table-container">
        <table className="custom-table">
          <thead>
            <tr>
              {canDeleteGuests && (
                <th style={{ width: 44, textAlign: 'center' }}>
                  <input
                    ref={selectAllCheckboxRef}
                    type="checkbox"
                    checked={isAllVisibleSelected}
                    onChange={handleToggleSelectAll}
                    disabled={loading || guests.length === 0}
                    aria-label="Pilih Semua"
                    title="Pilih Semua data pada halaman ini"
                    style={{ width: 16, height: 16, cursor: guests.length > 0 ? 'pointer' : 'not-allowed', accentColor: '#dc2626' }}
                  />
                </th>
              )}
              <th>Waktu</th>
              <th>Kategori</th>
              <th>Nama Pengunjung</th>
              <th>Instansi / Kampus</th>
              <th>No. Kartu</th>
              <th>Keperluan & Tujuan</th>
              <th>Lantai</th>
              <th>No. Identitas</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={canDeleteGuests ? 11 : 10} style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
                  Memuat data tamu...
                </td>
              </tr>
            ) : errorMessage ? (
              <tr>
                <td colSpan={canDeleteGuests ? 11 : 10} style={{ textAlign: 'center', padding: 30, color: '#ef4444' }}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>{errorMessage}</div>
                  <button className="btn btn-secondary btn-sm" onClick={() => fetchGuests(pagination.current_page)}>
                    Coba Muat Ulang
                  </button>
                </td>
              </tr>
            ) : guests.length === 0 ? (
              <tr>
                <td colSpan={canDeleteGuests ? 11 : 10} style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
                  Tidak ada data tamu yang sesuai dengan filter yang dipilih.
                </td>
              </tr>
            ) : (
              guests.map((g) => (
                <tr key={g.id} style={selectedGuestIds.includes(g.id) ? { background: '#fef2f2' } : undefined}>
                  {canDeleteGuests && (
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={selectedGuestIds.includes(g.id)}
                        onChange={() => handleToggleSelectRow(g.id)}
                        aria-label={`Pilih ${g.name}`}
                        style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#dc2626' }}
                      />
                    </td>
                  )}
                  <td style={{ fontSize: '0.8125rem' }}>
                    <div style={{ fontWeight: 600 }}>
                      {new Date(g.submitted_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}
                    </div>
                    <div style={{ color: '#64748b' }}>
                      {new Date(g.submitted_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </td>
                  <td>
                    {g.category === 'magang' ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        borderRadius: 6,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        background: '#f3e8ff',
                        color: '#7e22ce',
                        border: '1px solid #d8b4fe'
                      }}>
                        <GraduationCap size={13} />
                        <span>Magang</span>
                      </span>
                    ) : g.category === 'vendor' ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        borderRadius: 6,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        background: '#fefce8',
                        color: '#a16207',
                        border: '1px solid #fef08a'
                      }}>
                        <Wrench size={13} />
                        <span>Vendor</span>
                      </span>
                    ) : (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        borderRadius: 6,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: '#f0fdf4',
                        color: '#047857',
                        border: '1px solid #a7f3d0'
                      }}>
                        <User size={13} />
                        <span>Tamu</span>
                      </span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{g.name}</div>
                    {g.position && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{g.position}</div>}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{g.institution}</div>
                  </td>
                  <td>
                    {g.card_number ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        background: g.category === 'magang' ? '#faf5ff' : (g.category === 'vendor' ? '#fefce8' : '#eff6ff'),
                        border: g.category === 'magang' ? '1px solid #d8b4fe' : (g.category === 'vendor' ? '1px solid #fef08a' : '1px solid #bfdbfe'),
                        borderRadius: 6,
                        color: g.category === 'magang' ? '#7e22ce' : (g.category === 'vendor' ? '#a16207' : '#1d4ed8'),
                        fontWeight: 700,
                        fontSize: '0.75rem',
                        fontFamily: 'monospace'
                      }}>
                        {g.category === 'magang' ? <GraduationCap size={12} /> : (g.category === 'vendor' ? <Wrench size={12} /> : <CreditCard size={12} />)}
                        <span>{g.category === 'magang' ? `Magang ${g.card_number}` : (g.category === 'vendor' ? `Vendor ${g.card_number}` : `Tamu ${g.card_number}`)}</span>
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>-</span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontSize: '0.8125rem', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={g.purpose}>
                      {g.purpose}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Bertemu: {g.meeting_with} ({g.destination_division})
                    </div>
                  </td>
                  <td>
                    <span style={{
                      fontSize: '0.8125rem',
                      color: g.destination_floor && g.destination_floor !== '-' ? '#0284c7' : '#94a3b8',
                      fontWeight: 600
                    }}>
                      {g.destination_floor && g.destination_floor !== '-' ? g.destination_floor : 'Menunggu Verifikasi'}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: '#64748b' }}>
                      {g.masked_identity_number}
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={g.status} />
                    {g.status === 'Sudah Keluar' && (g.check_out_at || g.updated_at) && (
                      <div style={{
                        fontSize: '0.6875rem',
                        color: '#64748b',
                        marginTop: 4,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 3.5
                      }}>
                        <Clock size={11} style={{ color: '#94a3b8' }} />
                        <span>Keluar: {new Date(g.check_out_at || g.updated_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
                      </div>
                    )}
                    {g.status === 'Sedang Berkunjung' && g.check_in_at && (
                      <div style={{
                        fontSize: '0.6875rem',
                        color: '#0284c7',
                        marginTop: 4,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 3.5
                      }}>
                        <Clock size={11} style={{ color: '#0ea5e9' }} />
                        <span>Masuk: {new Date(g.check_in_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
                      </div>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <button
                        onClick={() => handleViewDetail(g.id)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '5px 8px' }}
                        title="Lihat Detail Tamu & Foto"
                      >
                        <Eye size={14} />
                      </button>

                      {isSecurity && g.status === 'Menunggu Verifikasi' && (
                        <button
                          onClick={() => handleOpenAction('verify', g)}
                          className="btn btn-success btn-sm"
                          style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                        >
                          <CheckCircle size={13} />
                          <span>Verifikasi</span>
                        </button>
                      )}

                      {isSecurity && (g.status === 'Sedang Berkunjung' || g.status === 'Terverifikasi') && (
                        <button
                          onClick={() => handleOpenAction('checkout', g)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 10px', fontSize: '0.75rem', color: '#b45309' }}
                        >
                          <LogOut size={13} />
                          <span>Check-Out</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar (10 data per halaman) */}
      {!errorMessage && pagination.total > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            marginTop: 16,
            padding: '12px 16px',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 10,
            fontSize: '0.8125rem',
            color: '#64748b',
          }}
        >
          <div>
            Menampilkan <strong>{pagination.from}</strong>–<strong>{pagination.to}</strong> dari{' '}
            <strong>{pagination.total}</strong> data (Halaman{' '}
            <strong>{pagination.current_page}</strong> dari <strong>{pagination.last_page}</strong>)
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => handlePageChange(Math.max(1, pagination.current_page - 1))}
              disabled={pagination.current_page <= 1 || loading}
              className="btn btn-secondary btn-sm"
              style={{
                opacity: pagination.current_page <= 1 || loading ? 0.5 : 1,
                cursor: pagination.current_page <= 1 || loading ? 'not-allowed' : 'pointer',
              }}
            >
              Sebelumnya
            </button>

            {(() => {
              const totalPages = Math.max(1, pagination.last_page || 1);
              const current = pagination.current_page || 1;
              const pageNumbers = [];

              for (let p = 1; p <= totalPages; p += 1) {
                if (
                  p === 1 ||
                  p === totalPages ||
                  (p >= current - 1 && p <= current + 1)
                ) {
                  pageNumbers.push(p);
                } else if (
                  pageNumbers[pageNumbers.length - 1] !== '...'
                ) {
                  pageNumbers.push('...');
                }
              }

              return pageNumbers.map((item, idx) =>
                item === '...' ? (
                  <span key={`ellipsis-${idx}`} style={{ padding: '0 4px', color: '#94a3b8' }}>
                    ...
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => item !== current && handlePageChange(item)}
                    disabled={loading}
                    className={`btn btn-sm ${item === current ? 'btn-primary' : 'btn-secondary'}`}
                    style={{
                      minWidth: 34,
                      justifyContent: 'center',
                      fontWeight: item === current ? 700 : 500,
                    }}
                  >
                    {item}
                  </button>
                )
              );
            })()}

            <button
              type="button"
              onClick={() => handlePageChange(Math.min(pagination.last_page, pagination.current_page + 1))}
              disabled={pagination.current_page >= pagination.last_page || loading}
              className="btn btn-secondary btn-sm"
              style={{
                opacity: pagination.current_page >= pagination.last_page || loading ? 0.5 : 1,
                cursor: pagination.current_page >= pagination.last_page || loading ? 'not-allowed' : 'pointer',
              }}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* GUEST DETAIL MODAL */}
      {selectedGuest && (
        <div className="modal-overlay" onClick={() => setSelectedGuest(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 760 }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  background: selectedGuest.category === 'magang' ? '#f3e8ff' : '#ecfdf5',
                  color: selectedGuest.category === 'magang' ? '#7e22ce' : '#059669',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {selectedGuest.category === 'magang' ? <GraduationCap size={20} /> : <Users size={20} />}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: '#0f172a' }}>
                    Detail Kunjungan {selectedGuest.category === 'magang' ? 'Anak Magang / PKL' : 'Tamu'}
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>ID Registrasi: #{selectedGuest.id}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 10px',
                  borderRadius: 9999,
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  background: selectedGuest.category === 'magang' ? '#f3e8ff' : '#ecfdf5',
                  color: selectedGuest.category === 'magang' ? '#7e22ce' : '#047857',
                  border: selectedGuest.category === 'magang' ? '1px solid #d8b4fe' : '1px solid #a7f3d0'
                }}>
                  {selectedGuest.category === 'magang' ? 'Magang / PKL' : (selectedGuest.category === 'vendor' ? 'Vendor / Kontraktor' : 'Tamu Umum')}
                </span>
                <StatusBadge status={selectedGuest.status} />
              </div>
            </div>

            <div className="modal-body">
              {/* Highlight Card Number if present */}
              <div style={{
                marginBottom: 18,
                padding: '12px 16px',
                borderRadius: 10,
                background: selectedGuest.card_number ? '#eff6ff' : '#f8fafc',
                border: selectedGuest.card_number ? '1px solid #bfdbfe' : '1px dashed #cbd5e1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <CreditCard size={20} style={{ color: selectedGuest.card_number ? '#1d4ed8' : '#94a3b8' }} />
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
                      No. Kartu Akses {selectedGuest.category === 'magang' ? '(Magang)' : (selectedGuest.category === 'vendor' ? '(Vendor)' : '(Tamu)')}
                    </div>
                    <div style={{
                      fontFamily: 'monospace',
                      fontSize: '1rem',
                      fontWeight: 700,
                      color: selectedGuest.card_number ? '#1e40af' : '#94a3b8'
                    }}>
                      {selectedGuest.card_number || 'Belum diisi'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: '0.75rem', color: '#047857', fontWeight: 600, background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '4px 10px', borderRadius: 6 }}>
                    {selectedGuest.card_number ? 'Kartu Aktif Digunakan' : 'Ditentukan saat verifikasi'}
                  </span>
                </div>
              </div>

              {/* Profile Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16, marginBottom: 20 }}>
                <div>
                  <span className="form-label">Nama {selectedGuest.category === 'magang' ? 'Mahasiswa/Siswa' : 'Lengkap'}</span>
                  <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '1rem' }}>{selectedGuest.name}</div>
                </div>
                <div>
                  <span className="form-label">{selectedGuest.category === 'magang' ? 'Asal Kampus / Sekolah' : 'Instansi / Perusahaan'}</span>
                  <div style={{ fontWeight: 600, color: '#0f172a' }}>{selectedGuest.institution}</div>
                </div>
                <div>
                  <span className="form-label">{selectedGuest.category === 'magang' ? 'Jurusan / Posisi' : 'Jabatan'}</span>
                  <div>{selectedGuest.position || '-'}</div>
                </div>
                <div>
                  <span className="form-label">Kontak (HP & Email)</span>
                  <div style={{ fontSize: '0.8125rem' }}>{selectedGuest.phone || '-'} • {selectedGuest.email || '-'}</div>
                </div>
                <div>
                  <span className="form-label">Keperluan Kunjungan</span>
                  <div style={{ fontWeight: 500 }}>{selectedGuest.purpose}</div>
                </div>
                <div>
                  <span className="form-label">Bertemu Dengan</span>
                  <div>{selectedGuest.meeting_with} ({selectedGuest.destination_division})</div>
                </div>
                <div>
                  <span className="form-label">Lantai Tujuan</span>
                  <div style={{
                    color: selectedGuest.destination_floor && selectedGuest.destination_floor !== '-' ? '#0284c7' : '#d97706',
                    fontWeight: 600
                  }}>
                    {selectedGuest.destination_floor && selectedGuest.destination_floor !== '-' ? selectedGuest.destination_floor : 'Menunggu Verifikasi Security (Lt. 11)'}
                  </div>
                </div>
                <div>
                  <span className="form-label">Identitas ({selectedGuest.identity_type})</span>
                  <div style={{ fontFamily: 'monospace', fontWeight: 600 }}>{selectedGuest.identity_number || '-'}</div>
                </div>
                <div>
                  <span className="form-label">Catatan Tambahan (Security)</span>
                  <div style={{ color: '#334155', fontStyle: selectedGuest.notes ? 'normal' : 'italic' }}>
                    {selectedGuest.notes || 'Tidak ada catatan'}
                  </div>
                </div>

                {selectedGuest.work_order_number && (
                  <div style={{ gridColumn: '1 / -1', background: '#fffbeb', border: '1px solid #fde68a', padding: 14, borderRadius: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#92400e' }}>
                        No. Surat Rekomendasi / Izin Kerja / Tugas:
                      </div>
                      {(selectedGuest.work_order_document_url || selectedGuest.has_work_order_document) && (
                        <span style={{ fontSize: '0.6875rem', background: '#dcfce7', color: '#15803d', fontWeight: 600, padding: '2px 8px', borderRadius: 4, border: '1px solid #bbf7d0' }}>
                          Dokumen Terlampir
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, color: '#78350f', fontSize: '0.9375rem', fontFamily: 'monospace', marginBottom: (selectedGuest.work_order_document_url || selectedGuest.has_work_order_document) ? 10 : 0 }}>
                      {selectedGuest.work_order_number}
                    </div>

                    {(selectedGuest.work_order_document_url || selectedGuest.has_work_order_document) && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#ffffff', padding: '10px 12px', borderRadius: 8, border: '1px solid #fef08a' }}>
                        <div style={{
                          width: 36,
                          height: 36,
                          borderRadius: 6,
                          background: (selectedGuest.work_order_document_url?.includes('application/pdf') || selectedGuest.work_order_document_url?.endsWith('.pdf')) ? '#fee2e2' : '#dbeafe',
                          color: (selectedGuest.work_order_document_url?.includes('application/pdf') || selectedGuest.work_order_document_url?.endsWith('.pdf')) ? '#dc2626' : '#2563eb',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.75rem'
                        }}>
                          {(selectedGuest.work_order_document_url?.includes('application/pdf') || selectedGuest.work_order_document_url?.endsWith('.pdf')) ? 'PDF' : 'FOTO'}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#0f172a' }}>
                            Bukti Surat Rekomendasi / Izin Kerja / Surat Dinas
                          </div>
                          <div style={{ fontSize: '0.6875rem', color: '#64748b' }}>
                            File resmi penugasan vendor di lingkungan holding
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenWorkOrderDoc(selectedGuest)}
                          disabled={docLoading}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.75rem', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 4, background: '#f8fafc' }}
                        >
                          <Eye size={14} />
                          <span>{docLoading ? 'Memuat...' : 'Buka Dokumen'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {(selectedGuest.category === 'vendor' || selectedGuest.items_brought_in || selectedGuest.items_brought_out) && (
                  <div style={{ gridColumn: '1 / -1', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12 }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Package size={15} style={{ color: '#047857' }} />
                        <span>Perbandingan Logistik Barang (Masuk vs Keluar)</span>
                      </span>
                      {selectedGuest.category === 'vendor' && (
                        <span style={{ fontSize: '0.6875rem', color: '#92400e', background: '#fef3c7', padding: '2px 8px', borderRadius: 4, fontWeight: 700 }}>
                          Audit Security Vendor
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                      <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: 12, borderRadius: 8 }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#065f46', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Package size={14} style={{ color: '#059669' }} />
                          <span>1. Barang Bawaan Masuk:</span>
                        </div>
                        <div style={{ fontSize: '0.8125rem', color: '#1e293b', whiteSpace: 'pre-line', background: '#ffffff', padding: '8px 10px', borderRadius: 6, border: '1px solid #dcfce7' }}>
                          {selectedGuest.items_brought_in || 'Tidak ada catatan barang masuk'}
                        </div>
                      </div>

                      <div style={{ background: '#fefce8', border: '1px solid #fef08a', padding: 12, borderRadius: 8 }}>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#713f12', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <LogOut size={14} style={{ color: '#a16207' }} />
                          <span>2. Barang Bawaan Keluar (Check-Out):</span>
                        </div>
                        <div style={{
                          fontSize: '0.8125rem',
                          color: selectedGuest.items_brought_out ? '#78350f' : '#94a3b8',
                          fontStyle: selectedGuest.items_brought_out ? 'normal' : 'italic',
                          whiteSpace: 'pre-line',
                          background: '#ffffff',
                          padding: '8px 10px',
                          borderRadius: 6,
                          border: '1px solid #fef9c3'
                        }}>
                          {selectedGuest.items_brought_out || 'Belum dicatat (menunggu pemeriksaan security saat check-out)'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Photo Row */}
              <div style={{ marginBottom: 20 }}>
                <span className="form-label" style={{ marginBottom: 6, display: 'block', fontWeight: 600 }}>Foto Wajah / Tamu</span>
                {selectedGuest.guest_photo_url ? (
                  <div
                    onClick={() => setPhotoModal({ isOpen: true, src: selectedGuest.guest_photo_url, title: `Foto Wajah: ${selectedGuest.name}` })}
                    style={{
                      cursor: 'pointer',
                      borderRadius: 10,
                      overflow: 'hidden',
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      maxHeight: 240,
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      padding: 10
                    }}
                  >
                    <img src={selectedGuest.guest_photo_url} alt="Foto Tamu" style={{ maxHeight: 220, maxWidth: '100%', objectFit: 'contain', borderRadius: 6 }} />
                  </div>
                ) : (
                  <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', background: '#f8fafc', borderRadius: 8, border: '1px dashed #cbd5e1' }}>
                    Tidak ada foto diri tamu
                  </div>
                )}
              </div>

              {/* Timestamps audit */}
              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 'var(--radius-md)',
                padding: '14px 18px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 12,
                fontSize: '0.75rem',
              }}>
                <div>
                  <div style={{ color: '#64748b' }}>Waktu Pengisian:</div>
                  <div style={{ fontWeight: 600 }}>{selectedGuest.submitted_at ? new Date(selectedGuest.submitted_at).toLocaleString('id-ID') : '-'}</div>
                </div>
                <div>
                  <div style={{ color: '#64748b' }}>Waktu Diverifikasi:</div>
                  <div style={{ fontWeight: 600 }}>{selectedGuest.verified_at ? new Date(selectedGuest.verified_at).toLocaleString('id-ID') : '-'}</div>
                  {(selectedGuest.verified_by?.name || selectedGuest.verified_by_user?.name) && (
                    <div style={{ color: '#64748b', marginTop: 2 }}>Oleh: {selectedGuest.verified_by?.name || selectedGuest.verified_by_user?.name}</div>
                  )}
                </div>
                <div>
                  <div style={{ color: '#64748b' }}>Waktu Masuk (Check-In):</div>
                  <div style={{ fontWeight: 600 }}>{selectedGuest.check_in_at ? new Date(selectedGuest.check_in_at).toLocaleString('id-ID') : '-'}</div>
                </div>
                <div>
                  <div style={{ color: '#64748b' }}>Waktu Keluar (Check-Out):</div>
                  <div style={{ fontWeight: 600 }}>{selectedGuest.check_out_at ? new Date(selectedGuest.check_out_at).toLocaleString('id-ID') : '-'}</div>
                  {(selectedGuest.checked_out_by?.name || selectedGuest.checked_out_by_user?.name) && (
                    <div style={{ color: '#64748b', marginTop: 2 }}>Oleh: {selectedGuest.checked_out_by?.name || selectedGuest.checked_out_by_user?.name}</div>
                  )}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button onClick={() => setSelectedGuest(null)} className="btn btn-secondary">
                Tutup
              </button>

              {isSecurity && selectedGuest.status === 'Menunggu Verifikasi' && (
                <button
                  onClick={() => { setSelectedGuest(null); handleOpenAction('verify', selectedGuest); }}
                  className="btn btn-success"
                >
                  <CheckCircle size={16} />
                  <span>Verifikasi & Check-In</span>
                </button>
              )}

              {isSecurity && (selectedGuest.status === 'Sedang Berkunjung' || selectedGuest.status === 'Terverifikasi') && (
                <button
                  onClick={() => { setSelectedGuest(null); handleOpenAction('checkout', selectedGuest); }}
                  className="btn btn-secondary"
                  style={{ color: '#b45309' }}
                >
                  <LogOut size={16} />
                  <span>Check-Out Keluar</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={actionConfirm.isOpen}
        onClose={() => setActionConfirm({ isOpen: false, type: '', guest: null, title: '', message: '' })}
        onConfirm={handleConfirmAction}
        title={actionConfirm.title}
        maxWidth={(actionConfirm.type === 'checkout' && (actionConfirm.guest?.category === 'vendor' || actionConfirm.guest?.items_brought_in)) ? 700 : 480}
        message={
          <div>
            <p style={{ marginBottom: 14 }}>{actionConfirm.message}</p>
            {(actionConfirm.type === 'verify' || actionConfirm.type === 'checkin') && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Ringkasan Instansi / Kampus & Keperluan Kunjungan */}
                {actionConfirm.guest && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                          Instansi / Kampus
                        </div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                          {actionConfirm.guest.institution || '-'}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                          Divisi / Unit Tujuan
                        </div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#047857', marginTop: 2 }}>
                          {actionConfirm.guest.destination_division || '-'}
                          {actionConfirm.guest.meeting_with && actionConfirm.guest.meeting_with !== '-'
                            ? ` • ${actionConfirm.guest.meeting_with}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                        Keperluan Kunjungan
                      </div>
                      <div style={{ fontSize: '0.84rem', color: '#0f172a', marginTop: 2, lineHeight: 1.45, whiteSpace: 'pre-line' }}>
                        {actionConfirm.guest.purpose || '-'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Info Khusus Vendor: Surat Rekomendasi / Izin Kerja & Barang Bawaan Masuk */}
                {actionConfirm.guest?.category === 'vendor' && (
                  <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: 12 }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#92400e', marginBottom: 2 }}>
                      No. Surat Rekomendasi / Izin Kerja Vendor:
                    </div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#78350f', fontFamily: 'monospace', marginBottom: 8 }}>
                      {actionConfirm.guest.work_order_number || '-'}
                    </div>

                    {(actionConfirm.guest.has_work_order_document || actionConfirm.guest.work_order_document_url) && (
                      <div style={{ marginBottom: 10 }}>
                        <button
                          type="button"
                          onClick={() => handleOpenWorkOrderDoc(actionConfirm.guest)}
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
                      {actionConfirm.guest.items_brought_in || 'Tidak ada catatan barang bawaan'}
                    </div>
                  </div>
                )}
                {/* 1. Lantai Tujuan */}
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: 12, borderRadius: 8 }}>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0369a1', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <Building2 size={16} style={{ color: '#0284c7' }} />
                    <span>Lantai Tujuan:</span>
                  </label>
                  <CustomSelect
                    value={actionConfirm.destinationFloor || 'Lantai 11'}
                    onChange={(val) => setActionConfirm(p => ({ ...p, destinationFloor: val }))}
                    controlStyle={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}
                    options={[
                      { value: 'Lantai 11', label: 'Lantai 11' },
                      { value: 'Lantai 15', label: 'Lantai 15' },
                      { value: 'Lantai 16', label: 'Lantai 16' },
                    ]}
                  />
                </div>

                {/* 2. Nomor Kartu Akses Fisik (Input Manual Security) */}
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: 12, borderRadius: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem', fontWeight: 700, color: '#1e40af' }}>
                      <CreditCard size={16} />
                      <span>No. Kartu Akses Fisik <span style={{ color: '#dc2626' }}>*</span></span>
                    </label>
                    <span style={{
                      padding: '2px 8px',
                      background: actionConfirm.guest?.category === 'magang' ? '#f8fafc' : (actionConfirm.guest?.category === 'vendor' ? '#fefce8' : '#ffffff'),
                      color: actionConfirm.guest?.category === 'magang' ? '#475569' : (actionConfirm.guest?.category === 'vendor' ? '#92400e' : '#1d4ed8'),
                      border: actionConfirm.guest?.category === 'magang' ? '1px solid #cbd5e1' : (actionConfirm.guest?.category === 'vendor' ? '1px solid #fde68a' : '1px solid #93c5fd'),
                      borderRadius: 6,
                      fontSize: '0.75rem',
                      fontWeight: 600
                    }}>
                      {actionConfirm.guest?.category === 'magang' ? 'Kartu Magang' : (actionConfirm.guest?.category === 'vendor' ? 'Kartu Vendor' : 'Kartu Tamu')}
                    </span>
                  </div>

                  <input
                    type="text"
                    className="form-input"
                    value={actionConfirm.cardNumber || ''}
                    onChange={(e) => setActionConfirm(p => ({ ...p, cardNumber: e.target.value }))}
                    placeholder="Masukkan nomor kartu (contoh: 001, 012)"
                    style={{ fontFamily: 'monospace', fontSize: '1rem', fontWeight: 700, color: '#1e3a8a', background: '#ffffff' }}
                  />
                  <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: 6 }}>
                    Masukkan nomor kartu akses fisik sesuai dengan kartu yang diserahkan oleh petugas security.
                  </div>
                </div>

                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: 12, borderRadius: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: actionConfirm.depositId ? 10 : 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="checkbox"
                        id="dep-confirm-check"
                        checked={actionConfirm.depositId}
                        onChange={(e) => setActionConfirm(p => ({ ...p, depositId: e.target.checked }))}
                        style={{ width: 16, height: 16, accentColor: '#059669' }}
                      />
                      <label htmlFor="dep-confirm-check" style={{ fontSize: '0.8125rem', fontWeight: 700, cursor: 'pointer', color: '#065f46' }}>
                        Penitipan Identitas di Pos Security
                      </label>
                    </div>
                    {actionConfirm.guest?.identity_type && (
                      <span style={{ fontSize: '0.6875rem', fontWeight: 700, background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 4, border: '1px solid #86efac' }}>
                        Pilihan di Form: {actionConfirm.guest.identity_type}
                      </span>
                    )}
                  </div>

                  {actionConfirm.depositId && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#065f46', marginBottom: 4, display: 'block' }}>
                          Jenis Identitas yang Dititipkan (Cek Ulang Security):
                        </label>
                        <CustomSelect
                          value={actionConfirm.identityType || 'KTP'}
                          onChange={(val) => setActionConfirm(p => ({ ...p, identityType: val }))}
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

                {/* 3. Catatan Tambahan (Opsional) oleh Security */}
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: 12, borderRadius: 8 }}>
                  <label style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <FileText size={16} style={{ color: '#047857' }} />
                    <span>Catatan Tambahan (Opsional):</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Nomor surat tugas / info tambahan tamu..."
                    value={actionConfirm.guestNotes || ''}
                    onChange={(e) => setActionConfirm(p => ({ ...p, guestNotes: e.target.value }))}
                    style={{ fontSize: '0.875rem' }}
                  />
                  <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                    *Petugas security dapat menginput nomor surat tugas atau catatan sebelum konfirmasi verifikasi.
                  </span>
                </div>
              </div>
            )}

            {actionConfirm.type === 'checkout' && (actionConfirm.guest?.category === 'vendor' || actionConfirm.guest?.items_brought_in) && (
              <div style={{ marginTop: 12 }}>
                {actionConfirm.guest?.work_order_number && (
                  <div style={{ marginBottom: 10, fontSize: '0.75rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 10px', fontWeight: 600 }}>
                    No. Surat Rekomendasi / Izin Kerja: <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{actionConfirm.guest.work_order_number}</span>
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
                      {actionConfirm.guest?.items_brought_in || 'Tidak ada catatan barang bawaan masuk'}
                    </div>
                  </div>

                  {/* Kanan: Form Barang Keluar */}
                  <div style={{ background: '#fefce8', border: '1px solid #fde68a', padding: 12, borderRadius: 8, display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                      <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#713f12', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <LogOut size={15} style={{ color: '#a16207' }} />
                        <span>Form Barang Keluar (Cek Security): {actionConfirm.guest?.category === 'vendor' && <span style={{ color: '#dc2626' }}>*</span>}</span>
                      </label>
                      {actionConfirm.guest?.items_brought_in && (
                        <button
                          type="button"
                          onClick={() => setActionConfirm(p => ({ ...p, itemsBroughtOut: actionConfirm.guest.items_brought_in }))}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.6875rem', padding: '2px 8px', background: '#ffffff', borderColor: '#fcd34d', color: '#92400e' }}
                          title="Salin daftar barang masuk jika semua peralatan yang keluar sama"
                        >
                          Samakan Masuk
                        </button>
                      )}
                    </div>
                    <VendorItemsSelect
                      value={actionConfirm.itemsBroughtOut || ''}
                      onChange={(val) => setActionConfirm(p => ({ ...p, itemsBroughtOut: val }))}
                      placeholder="-- Pilih Barang Keluar (Bisa Pilih Lebih dari 1) --"
                      theme="amber"
                    />
                  </div>
                </div>

                <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 8, display: 'block' }}>
                  *Security memeriksa fisik barang keluar vendor dan membandingkannya dengan daftar barang masuk sebelum konfirmasi check-out.
                </span>
              </div>
            )}
          </div>
        }
        confirmText="Ya, Lanjutkan"
        confirmType={actionConfirm.type === 'delete' ? 'danger' : 'primary'}
        isLoading={actionLoading}
      />

      {/* Bulk Delete Confirmation */}
      <ConfirmationDialog
        isOpen={isBulkDeleteOpen}
        onClose={() => !bulkDeleting && setIsBulkDeleteOpen(false)}
        onConfirm={handleBulkDelete}
        title="Hapus Data Kunjungan Tamu?"
        message={`Apakah Anda yakin ingin menghapus ${selectedGuestIds.length} data tamu yang dipilih secara permanen? Riwayat penitipan identitas terkait juga akan dihapus.`}
        confirmType="danger"
        confirmText="Ya, Hapus"
        isLoading={bulkDeleting}
      />

      {/* Zoom Photo & Document Modal */}
      <ImageModal
        isOpen={photoModal.isOpen}
        onClose={handleClosePhotoModal}
        src={photoModal.src}
        title={photoModal.title}
        isPdf={photoModal.isPdf}
        externalUrl={photoModal.externalUrl}
        downloadName={photoModal.downloadName}
      />
    </div>
  );
};

export default GuestList;
