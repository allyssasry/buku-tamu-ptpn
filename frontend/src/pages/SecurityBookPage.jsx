import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAutoRefresh, notifyLiveDataChange } from '../hooks/useAutoRefresh';
import { readFastCache, writeFastCache, removeFastCache } from '../utils/fastCache';
import StatusBadge from '../components/StatusBadge';
import CameraCapture from '../components/CameraCapture';
import ConfirmationDialog from '../components/ConfirmationDialog';
import ImageModal from '../components/ImageModal';
import {
  ShieldCheck,
  PlusCircle,
  Search,
  Eye,
  CheckCircle2,
  AlertCircle,
  Calendar,
  RotateCcw,
  X,
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp,
  User,
  Camera,
  FileText,
  ArrowRight,
  Trash2,
  ListChecks,
  History,
  PlayCircle,
  Clock
} from 'lucide-react';

const ACTIVE_SESSION_STORAGE_KEY = 'active_security_checklist_id';

const CONDITION_OPTIONS = [
  {
    value: 'Aman',
    label: 'Aman',
    idleBg: '#f8fafc',
    idleBorder: '#e2e8f0',
    activeBg: '#ecfdf5',
    activeBorder: '#047857',
    badgeBg: '#dcfce7',
    color: '#047857',
  },
  {
    value: 'Perlu Perhatian',
    label: 'Perlu Perhatian',
    idleBg: '#f8fafc',
    idleBorder: '#e2e8f0',
    activeBg: '#fffbeb',
    activeBorder: '#d97706',
    badgeBg: '#fef3c7',
    color: '#b45309',
  },
  {
    value: 'Insiden',
    label: 'Insiden',
    idleBg: '#f8fafc',
    idleBorder: '#e2e8f0',
    activeBg: '#fef2f2',
    activeBorder: '#dc2626',
    badgeBg: '#fee2e2',
    color: '#b91c1c',
  },
];

const getConditionMeta = (condition) =>
  CONDITION_OPTIONS.find((opt) => opt.value === condition) || null;

const formatAutoDateTime = (dateValue) => {
  const dt = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return '-';
  const datePart = dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = dt.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${datePart} • ${timePart} WIB`;
};

const SecurityBookPage = () => {
  const { user, isSecurity, isAdmin } = useAuth();
  const canDeleteSession = isSecurity || isAdmin;
  const [searchParams, setSearchParams] = useSearchParams();

  // View tab: 'sessions' (main checklist history + Add Check) | 'legacy' (old logs)
  const [activeTab, setActiveTab] = useState(() => {
    const tabParam = searchParams.get('tab');
    return tabParam === 'legacy' ? 'legacy' : 'sessions';
  });

  // Master data & template (hydrated from fastCache for instant render)
  const [initialTemplateCache] = useState(() => readFastCache('security_book_template'));
  const [initialSessionsCache] = useState(() =>
    searchParams.get('tab') === 'legacy' ? null : readFastCache('security_book_sessions_p1')
  );
  const initialSilentHistoryRef = useRef(Boolean(initialSessionsCache));

  const [buildings, setBuildings] = useState(() => initialTemplateCache?.buildings || []);
  const [floors, setFloors] = useState(
    () => (initialTemplateCache?.floors?.length ? initialTemplateCache.floors : ['Lantai 11', 'Lantai 15'])
  );
  const [floorsByBuilding, setFloorsByBuilding] = useState(
    () => initialTemplateCache?.floors_by_building || {}
  );
  const [allFloors, setAllFloors] = useState(
    () =>
      initialTemplateCache?.all_floors?.length
        ? initialTemplateCache.all_floors
        : initialTemplateCache?.floors?.length
        ? initialTemplateCache.floors
        : ['Lantai 11', 'Lantai 15']
  );
  const [masterFloors] = useState([]);
  const [areas, setAreas] = useState([]);
  const [officers, setOfficers] = useState(() => initialTemplateCache?.officers || []);

  // History sessions table state (main Security Book landing view)
  const [sessions, setSessions] = useState(() => initialSessionsCache?.sessions || []);
  const [loadingHistory, setLoadingHistory] = useState(() => !initialSessionsCache);
  const [histPage, setHistPage] = useState(1);
  const [histPagination, setHistPagination] = useState(
    () =>
      initialSessionsCache?.pagination || {
        current_page: 1,
        last_page: 1,
        total: 0,
        from: 0,
        to: 0,
      }
  );
  const [histSearch, setHistSearch] = useState('');
  const [histBuilding, setHistBuilding] = useState('all');
  const [histFloor, setHistFloor] = useState('all');
  const [histStatus, setHistStatus] = useState('all');
  const [histDate, setHistDate] = useState('');
  const [selectedSessionIds, setSelectedSessionIds] = useState([]);
  const selectAllCheckboxRef = useRef(null);

  // Create / Active Checklist Modal State (triggered by "+ Tambah Pengecekan Area" or "Lanjutkan")
  const [isChecklistModalOpen, setIsChecklistModalOpen] = useState(false);
  const [selectedBuildingId, setSelectedBuildingId] = useState('');
  const [selectedFloor, setSelectedFloor] = useState('Lantai 11');
  const [officerName, setOfficerName] = useState('');
  const [liveClock, setLiveClock] = useState(() => new Date());
  const [startingSession, setStartingSession] = useState(false);
  const [checklistError, setChecklistError] = useState('');

  const [activeSession, setActiveSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [expandedItemId, setExpandedItemId] = useState(null);
  const [draftDescriptions, setDraftDescriptions] = useState({});
  const [savingItemId, setSavingItemId] = useState(null);
  const [savedNoticeId, setSavedNoticeId] = useState(null);
  const [itemErrors, setItemErrors] = useState({});
  const [savingTempDrafts, setSavingTempDrafts] = useState(false);
  const [uploadingPhotoItemId, setUploadingPhotoItemId] = useState(null);
  const [completingSession, setCompletingSession] = useState(false);

  // History session detail modal & bulk delete state
  const [detailModal, setDetailModal] = useState({ isOpen: false, loading: false, session: null });
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [deletingSession, setDeletingSession] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState(null);

  // Legacy patrol logs state (preserved)
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || 'all');
  const [buildingFilter, setBuildingFilter] = useState(() => searchParams.get('building_id') || 'all');
  const [areaFilter, setAreaFilter] = useState(() => searchParams.get('area_id') || 'all');
  const [dateFilter, setDateFilter] = useState(() => searchParams.get('date') || '');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');

  // Image zoom modal
  const [photoModal, setPhotoModal] = useState({ isOpen: false, src: '', title: '' });

  const fetchTemplateAndAreas = useCallback(async () => {
    try {
      const tplRes = await api.get('/security-checklists/template', { params: { _ts: Date.now() } });
      const tplData = tplRes.data || {};
      const bList = tplData.buildings || [];
      setBuildings(bList);
      if (tplData.floors?.length) {
        setFloors(tplData.floors);
      }
      if (tplData.floors_by_building) {
        setFloorsByBuilding(tplData.floors_by_building);
      }
      if (tplData.all_floors?.length) {
        setAllFloors(tplData.all_floors);
      } else if (tplData.floors?.length) {
        setAllFloors(tplData.floors);
      }
      if (Array.isArray(tplData.officers)) {
        setOfficers(tplData.officers);
      }

      const defaultId =
        tplData.default_building_id ||
        bList.find((b) => b.name?.toLowerCase().includes('agro plaza'))?.id ||
        bList[0]?.id ||
        '';
      setSelectedBuildingId((prev) => prev || String(defaultId));
      writeFastCache('security_book_template', tplData);
    } catch (err) {
      console.error('Gagal memuat template Security Book:', err);
    }
  }, []);

  const fetchLegacyAreas = useCallback(async () => {
    if (areas.length > 0) return;
    try {
      const areasRes = await api.get('/areas', { params: { active_only: true } });
      setAreas(areasRes.data || []);
    } catch (err) {
      console.error('Gagal memuat master area legacy:', err);
    }
  }, [areas.length]);

  const getFloorsForBuilding = useCallback(
    (buildingId) => {
      if (!buildingId) return [];
      const bKey = String(buildingId);
      const list = [];
      const seen = new Set();

      const pushFloor = (name) => {
        const clean = String(name || '').trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(clean);
        }
      };

      (floorsByBuilding[bKey] || []).forEach(pushFloor);

      masterFloors
        .filter((fl) => String(fl.building_id) === bKey && fl.active !== false)
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'id', { numeric: true }))
        .forEach((fl) => pushFloor(fl.name));

      areas
        .filter((ar) => String(ar.building_id) === bKey && ar.active !== false && ar.floor)
        .sort((a, b) => String(a.floor || '').localeCompare(String(b.floor || ''), 'id', { numeric: true }))
        .forEach((ar) => pushFloor(ar.floor));

      if (list.length === 0) {
        const targetBuilding = buildings.find((b) => String(b.id) === bKey);
        if (targetBuilding?.name?.toLowerCase().includes('agro plaza')) {
          floors.forEach(pushFloor);
        }
      }

      return list;
    },
    [floorsByBuilding, masterFloors, areas, buildings, floors]
  );

  const modalFloorOptions = useMemo(
    () => getFloorsForBuilding(selectedBuildingId),
    [getFloorsForBuilding, selectedBuildingId]
  );

  const historyFloorOptions = useMemo(() => {
    if (histBuilding !== 'all') {
      return getFloorsForBuilding(histBuilding);
    }
    const list = [];
    const seen = new Set();
    const pushFloor = (name) => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    };
    allFloors.forEach(pushFloor);
    masterFloors.filter((fl) => fl.active !== false).forEach((fl) => pushFloor(fl.name));
    areas.filter((ar) => ar.active !== false).forEach((ar) => pushFloor(ar.floor));
    return list;
  }, [histBuilding, getFloorsForBuilding, allFloors, masterFloors, areas]);

  const fetchHistorySessions = useCallback(async (pageOverride = null, { silent = false } = {}) => {
    try {
      if (!silent) {
        setLoadingHistory(true);
      }
      const targetPage = pageOverride ?? histPage;
      const params = {
        page: targetPage,
        building_id: histBuilding !== 'all' ? histBuilding : undefined,
        floor: histFloor !== 'all' ? histFloor : undefined,
        status: histStatus !== 'all' ? histStatus : undefined,
        date: histDate || undefined,
        search: histSearch || undefined,
        _ts: Date.now(),
      };
      const res = await api.get('/security-checklists', { params });
      const payload = res.data || {};
      const rows = payload.data || [];
      const nextHistPagination = {
        current_page: payload.current_page || 1,
        last_page: payload.last_page || 1,
        total: payload.total || rows.length,
        from: payload.from || 0,
        to: payload.to || rows.length,
      };
      setSessions(rows);
      setHistPagination(nextHistPagination);
      if (
        targetPage === 1 &&
        histBuilding === 'all' &&
        histFloor === 'all' &&
        histStatus === 'all' &&
        !histDate &&
        !histSearch
      ) {
        writeFastCache('security_book_sessions_p1', {
          sessions: rows,
          pagination: nextHistPagination,
        });
      }
      if (!silent) {
        setSelectedSessionIds([]);
      }
    } catch (err) {
      console.error('Gagal memuat riwayat sesi checklist:', err);
    } finally {
      if (!silent) {
        setLoadingHistory(false);
      }
    }
  }, [histPage, histBuilding, histFloor, histStatus, histDate, histSearch]);

  const fetchLegacyLogs = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setLoadingLogs(true);
      }
      const params = {
        status: statusFilter !== 'all' ? statusFilter : undefined,
        building_id: buildingFilter !== 'all' ? buildingFilter : undefined,
        area_id: areaFilter !== 'all' ? areaFilter : undefined,
        date: dateFilter || undefined,
        search: search || undefined,
      };
      const res = await api.get('/security-logs', { params });
      setLogs(res.data?.data || []);
    } catch (err) {
      console.error('Gagal memuat riwayat patroli lama:', err);
    } finally {
      if (!silent) {
        setLoadingLogs(false);
      }
    }
  }, [statusFilter, buildingFilter, areaFilter, dateFilter, search]);

  const loadSessionIntoModal = useCallback(async (sessionId, expandFirstUnchecked = true) => {
    if (!sessionId) return;
    try {
      setIsChecklistModalOpen(true);
      setLoadingSession(true);
      setChecklistError('');
      const res = await api.get(`/security-checklists/${sessionId}`);
      const sess = res.data;
      setActiveSession(sess);

      const drafts = {};
      (sess.items || []).forEach((it) => {
        drafts[it.id] = it.description || '';
      });
      setDraftDescriptions(drafts);

      sessionStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, String(sess.id));
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('session', String(sess.id));
        return next;
      }, { replace: true });

      if (expandFirstUnchecked && sess.items?.length) {
        const firstUnchecked = sess.items.find((it) => !it.is_checked) || sess.items[0];
        setExpandedItemId(firstUnchecked?.id || null);
      }
    } catch (err) {
      console.error('Gagal memuat sesi checklist:', err);
      sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      setActiveSession(null);
      setIsChecklistModalOpen(false);
      setFeedbackNotice({
        type: 'error',
        text: err.response?.data?.message || 'Gagal membuka sesi checklist. Silakan coba muat ulang halaman.',
      });
    } finally {
      setLoadingSession(false);
    }
  }, [setSearchParams]);

  useEffect(() => {
    fetchTemplateAndAreas();

    // Restore open checklist modal if user refreshed page mid-inspection
    const sessionParam = searchParams.get('session') || sessionStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (sessionParam && isSecurity) {
      loadSessionIntoModal(sessionParam, true);
    }
  }, [fetchTemplateAndAreas, isSecurity]);

  useEffect(() => {
    if (activeTab === 'sessions') {
      if (initialSilentHistoryRef.current) {
        initialSilentHistoryRef.current = false;
        fetchHistorySessions(null, { silent: true });
      } else {
        fetchHistorySessions();
      }
    } else if (activeTab === 'legacy') {
      fetchLegacyAreas();
      fetchLegacyLogs();
    }
  }, [activeTab, fetchHistorySessions, fetchLegacyAreas, fetchLegacyLogs]);

  useAutoRefresh(
    () => {
      if (activeTab === 'sessions') {
        fetchHistorySessions(null, { silent: true });
      } else if (activeTab === 'legacy') {
        fetchLegacyLogs({ silent: true });
      }
    },
    {
      intervalMs: 3000,
      enabled:
        !isChecklistModalOpen &&
        !detailModal.isOpen &&
        !isBulkDeleteOpen &&
        selectedSessionIds.length === 0,
    }
  );

  // Live clock tick while Add Check Step 1 modal is open
  useEffect(() => {
    if (!isChecklistModalOpen || activeSession) return undefined;
    setLiveClock(new Date());
    const timer = setInterval(() => setLiveClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, [isChecklistModalOpen, activeSession]);

  // Open "+ Tambah Pengecekan Area" modal (Step 1: Pilih Gedung, Lantai, Petugas Jaga & Waktu Otomatis)
  const handleOpenAddCheckModal = () => {
    fetchTemplateAndAreas();
    const defaultBuilding =
      buildings.find((b) => b.name?.toLowerCase().includes('agro plaza'))?.id ||
      buildings[0]?.id ||
      '';
    const bIdStr = String(defaultBuilding);
    const initialFloors = getFloorsForBuilding(bIdStr);
    setSelectedBuildingId(bIdStr);
    setSelectedFloor(initialFloors[0] || floors[0] || 'Lantai 11');
    setOfficerName('');
    setLiveClock(new Date());
    setChecklistError('');
    setActiveSession(null);
    setExpandedItemId(null);
    sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('session');
      return next;
    }, { replace: true });
    setIsChecklistModalOpen(true);
  };

  // Save in-progress drafts silently without auto-marking unchecked items as Sudah Diperiksa, then close modal
  const handleCloseChecklistModal = async () => {
    if (activeSession && activeSession.status !== 'Selesai') {
      const items = activeSession.items || [];
      const dirtyDrafts = items.filter(
        (it) =>
          draftDescriptions[it.id] !== undefined &&
          String(draftDescriptions[it.id]) !== String(it.description ?? '')
      );

      if (dirtyDrafts.length > 0) {
        setSavingTempDrafts(true);
        try {
          await Promise.all(
            dirtyDrafts.map((it) =>
              api.put(`/security-checklists/items/${it.id}`, {
                description: draftDescriptions[it.id] ?? '',
              })
            )
          );
        } catch (err) {
          console.warn('Sebagian draf uraian gagal tersimpan saat tutup sementara:', err);
        } finally {
          setSavingTempDrafts(false);
        }
      }
    }

    sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('session');
      return next;
    }, { replace: true });
    setIsChecklistModalOpen(false);
    setActiveSession(null);
    setExpandedItemId(null);
    setItemErrors({});
    removeFastCache('security_book_sessions_p1');
    removeFastCache('dashboard');
    fetchHistorySessions(null, { silent: true });
  };

  // Start new empty checklist session
  const handleStartSession = async (e) => {
    e?.preventDefault();
    setChecklistError('');

    if (!selectedBuildingId) {
      return setChecklistError('Pilih gedung yang akan diperiksa.');
    }
    if (!selectedFloor) {
      return setChecklistError('Pilih lantai yang akan diperiksa.');
    }
    if (!officerName.trim()) {
      return setChecklistError('Masukkan nama petugas jaga terlebih dahulu.');
    }

    setStartingSession(true);
    try {
      const res = await api.post('/security-checklists', {
        building_id: Number(selectedBuildingId),
        floor: selectedFloor,
        officer_name: officerName.trim(),
      });
      const newSession = res.data.session;
      setActiveSession(newSession);

      const drafts = {};
      (newSession.items || []).forEach((it) => {
        drafts[it.id] = it.description || '';
      });
      setDraftDescriptions(drafts);

      sessionStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, String(newSession.id));
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('session', String(newSession.id));
        return next;
      }, { replace: true });

      setExpandedItemId(newSession.items?.[0]?.id || null);
      setSessions((prev) => [newSession, ...prev.filter((s) => s.id !== newSession.id)].slice(0, 10));
      removeFastCache('security_book_sessions_p1');
      removeFastCache('dashboard');
      fetchHistorySessions(null, { silent: true });
      notifyLiveDataChange('security-book');
    } catch (err) {
      setChecklistError(err.response?.data?.message || 'Gagal memulai sesi pemeriksaan.');
    } finally {
      setStartingSession(false);
    }
  };

  // Select condition status (Aman / Perlu Perhatian / Insiden) for a location item
  const handleSelectItemCondition = async (item, conditionValue) => {
    if (!activeSession || activeSession.status === 'Selesai') return;

    const nextCondition = item.condition_status === conditionValue ? null : conditionValue;
    const currentDesc = String(draftDescriptions[item.id] ?? item.description ?? '');
    const needsDesc = nextCondition === 'Perlu Perhatian' || nextCondition === 'Insiden';
    const losesChecked = Boolean(
      item.is_checked && (!nextCondition || (needsDesc && !currentDesc.trim()))
    );

    setItemErrors((prev) => {
      if (!prev[item.id]) return prev;
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    const prevItems = activeSession.items || [];
    const optimisticItems = prevItems.map((it) =>
      it.id === item.id
        ? {
          ...it,
          condition_status: nextCondition,
          is_checked: losesChecked ? false : it.is_checked,
        }
        : it
    );

    setActiveSession((prev) => ({
      ...prev,
      checked_items: optimisticItems.filter((it) => it.is_checked).length,
      items: optimisticItems,
    }));

    try {
      const payload = { condition_status: nextCondition };
      if (losesChecked) {
        payload.is_checked = false;
      }
      const res = await api.put(`/security-checklists/items/${item.id}`, payload);
      setActiveSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          checked_items: res.data.checked_items ?? prev.checked_items,
          total_items: res.data.total_items ?? prev.total_items,
          items: prev.items.map((it) => (it.id === item.id ? res.data.item : it)),
        };
      });
    } catch (err) {
      console.error('Gagal memperbarui kondisi lokasi:', err);
      setActiveSession((prev) => (prev ? { ...prev, items: prevItems } : prev));
      alert(err.response?.data?.message || 'Gagal menyimpan kondisi lokasi.');
    }
  };

  // Quietly persist draft description without forcing Sudah Diperiksa status
  const handleSaveDraftDescription = async (item) => {
    if (!activeSession || activeSession.status === 'Selesai') return true;
    const desc = draftDescriptions[item.id] ?? '';
    if (desc === (item.description ?? '')) return true;

    const needsDesc = item.condition_status === 'Perlu Perhatian' || item.condition_status === 'Insiden';
    if (item.is_checked && needsDesc && !desc.trim()) {
      return false;
    }

    try {
      const res = await api.put(`/security-checklists/items/${item.id}`, {
        description: desc,
      });
      setActiveSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) => (it.id === item.id ? res.data.item : it)),
        };
      });
      return true;
    } catch {
      return false;
    }
  };

  // Upload photo to a specific location item
  const handleUploadItemPhoto = async (itemId, base64Photo) => {
    if (!base64Photo || !activeSession || activeSession.status === 'Selesai') return;
    setUploadingPhotoItemId(itemId);
    try {
      const res = await api.post(`/security-checklists/items/${itemId}/photos`, {
        photo: base64Photo,
      });
      const newPhoto = res.data.photo;
      setActiveSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.id === itemId
              ? { ...it, photos: [...(it.photos || []), newPhoto] }
              : it
          ),
        };
      });
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengunggah foto dokumentasi.');
    } finally {
      setUploadingPhotoItemId(null);
    }
  };

  // Delete photo from a location item
  const handleDeleteItemPhoto = async (itemId, photoId) => {
    if (!activeSession || activeSession.status === 'Selesai') return;
    try {
      await api.delete(`/security-checklists/photos/${photoId}`);
      setActiveSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.id === itemId
              ? { ...it, photos: (it.photos || []).filter((p) => p.id !== photoId) }
              : it
          ),
        };
      });
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menghapus foto.');
    }
  };

  // Save inspection result, validate condition & required description, and automatically mark Sudah Diperiksa
  const handleSaveInspection = async (item, index, { goNext = false } = {}) => {
    if (!activeSession || activeSession.status === 'Selesai') return false;

    const condition = item.condition_status;
    const desc = String(draftDescriptions[item.id] ?? item.description ?? '');
    const requiresDescription = condition === 'Perlu Perhatian' || condition === 'Insiden';

    if (!condition) {
      setItemErrors((prev) => ({
        ...prev,
        [item.id]: 'Pilih kondisi pemeriksaan (Aman, Perlu Perhatian, atau Insiden) terlebih dahulu.',
      }));
      return false;
    }

    if (requiresDescription && !desc.trim()) {
      setItemErrors((prev) => ({
        ...prev,
        [item.id]: `Untuk kondisi ${condition}, uraian pemeriksaan wajib diisi.`,
      }));
      return false;
    }

    setItemErrors((prev) => {
      if (!prev[item.id]) return prev;
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    setSavingItemId(item.id);
    try {
      const res = await api.put(`/security-checklists/items/${item.id}`, {
        save_inspection: true,
        condition_status: condition,
        description: desc,
      });

      const updatedItem = res.data.item;
      setActiveSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          checked_items: res.data.checked_items,
          total_items: res.data.total_items,
          items: prev.items.map((it) => (it.id === item.id ? updatedItem : it)),
        };
      });

      setSavedNoticeId(item.id);
      setTimeout(() => {
        setSavedNoticeId((curr) => (curr === item.id ? null : curr));
      }, 2200);

      removeFastCache('security_book_sessions_p1');
      removeFastCache('dashboard');
      fetchHistorySessions(null, { silent: true });
      notifyLiveDataChange('security-book');

      if (goNext) {
        const items = activeSession?.items || [];
        if (index + 1 < items.length) {
          setExpandedItemId(items[index + 1].id);
        } else {
          setExpandedItemId(null);
        }
      }
      return true;
    } catch (err) {
      const msg = err.response?.data?.message || 'Gagal menyimpan pemeriksaan lokasi.';
      setItemErrors((prev) => ({ ...prev, [item.id]: msg }));
      return false;
    } finally {
      setSavingItemId(null);
    }
  };

  // Complete session only after all locations have saved inspection results
  const handleCompleteSession = async () => {
    if (!activeSession) return;
    const incompleteItems = (activeSession.items || []).filter(
      (it) => !it.is_checked || !it.condition_status
    );
    if (incompleteItems.length > 0) {
      setExpandedItemId(incompleteItems[0].id);
      alert(
        `Masih terdapat ${incompleteItems.length} lokasi yang belum diperiksa. Silakan selesaikan seluruh checklist sebelum mengakhiri pemeriksaan.`
      );
      return;
    }

    setCompletingSession(true);
    try {
      await api.post(`/security-checklists/${activeSession.id}/complete`);
      sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('session');
        return next;
      }, { replace: true });
      const completedId = activeSession.id;
      setIsChecklistModalOpen(false);
      setActiveSession(null);
      setExpandedItemId(null);
      setSessions((prev) =>
        prev.map((s) => (s.id === completedId ? { ...s, status: 'Selesai' } : s))
      );
      removeFastCache('security_book_sessions_p1');
      removeFastCache('dashboard');
      fetchHistorySessions(null, { silent: true });
      notifyLiveDataChange('security-book');
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menyelesaikan sesi pemeriksaan.');
    } finally {
      setCompletingSession(false);
    }
  };

  // Open detail modal in History table
  const handleOpenSessionDetail = async (sessionId) => {
    setDetailModal({ isOpen: true, loading: true, session: null });
    try {
      const res = await api.get(`/security-checklists/${sessionId}`);
      setDetailModal({ isOpen: true, loading: false, session: res.data });
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memuat detail sesi pemeriksaan.');
      setDetailModal({ isOpen: false, loading: false, session: null });
    }
  };

  // Bulk delete selected checklist sessions permanently
  const handleBulkDeleteSessions = async () => {
    if (!canDeleteSession || selectedSessionIds.length === 0) return;

    const idsToDelete = [...selectedSessionIds];
    setDeletingSession(true);
    try {
      const res = await api.post('/security-checklists/bulk-delete', { ids: idsToDelete }, { timeout: 60000 });

      const deletedSet = new Set(idsToDelete.map(String));
      const storedId = sessionStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);

      if (
        (activeSession && deletedSet.has(String(activeSession.id))) ||
        (storedId && deletedSet.has(String(storedId)))
      ) {
        sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (next.get('session') && deletedSet.has(String(next.get('session')))) {
            next.delete('session');
          }
          return next;
        }, { replace: true });
        setIsChecklistModalOpen(false);
        setActiveSession(null);
        setExpandedItemId(null);
      }

      if (detailModal.session && deletedSet.has(String(detailModal.session.id))) {
        setDetailModal({ isOpen: false, loading: false, session: null });
      }

      setSelectedSessionIds([]);
      setIsBulkDeleteOpen(false);
      setFeedbackNotice({
        type: 'success',
        text: res.data?.message || `${idsToDelete.length} sesi pemeriksaan berhasil dihapus.`,
      });

      setSessions((prev) => prev.filter((s) => !deletedSet.has(String(s.id))));
      removeFastCache('security_book_sessions_p1');
      removeFastCache('dashboard');
      const remainingOnPage = sessions.length - idsToDelete.length;
      if (remainingOnPage <= 0 && histPage > 1) {
        setHistPage((p) => Math.max(1, p - 1));
      } else {
        fetchHistorySessions(null, { silent: true });
      }
      notifyLiveDataChange('security-book');
    } catch (err) {
      const data = typeof err.response?.data === 'object' && err.response?.data !== null ? err.response.data : {};
      let errorText = data.message;
      if (!errorText) {
        if (err.code === 'ECONNABORTED') {
          errorText = 'Permintaan memakan waktu terlalu lama (timeout). Silakan coba lagi.';
        } else if (!err.response) {
          errorText = 'Tidak dapat terhubung ke server API. Periksa koneksi internet Anda.';
        } else {
          errorText = `Gagal menghapus sesi pemeriksaan yang dipilih (HTTP ${err.response.status}).`;
        }
      }
      setIsBulkDeleteOpen(false);
      setFeedbackNotice({
        type: 'error',
        text: errorText,
      });
    } finally {
      setDeletingSession(false);
    }
  };

  // Legacy filters helper
  const handleResetLegacyFilters = () => {
    setStatusFilter('all');
    setBuildingFilter('all');
    setAreaFilter('all');
    setDateFilter('');
    setSearch('');
  };

  const getAreaBuildingId = (a) => {
    if (a.building_id) return String(a.building_id);
    if (a.building?.id) return String(a.building.id);
    return String(buildings[0]?.id || '1');
  };

  const filteredLegacyAreas =
    buildingFilter !== 'all'
      ? areas.filter((a) => getAreaBuildingId(a) === String(buildingFilter))
      : areas;

  const progressTotal = activeSession?.total_items || 0;
  const progressChecked = activeSession?.checked_items || 0;
  const progressPercent = progressTotal > 0 ? Math.round((progressChecked / progressTotal) * 100) : 0;
  const incompleteLocationsCount = (activeSession?.items || []).filter(
    (it) => !it.is_checked || !it.condition_status
  ).length;
  const inProgressRows = sessions.filter((s) => s.status === 'Sedang Berjalan');

  const visibleSessionIds = sessions.map((s) => s.id);
  const selectedVisibleCount = visibleSessionIds.filter((id) => selectedSessionIds.includes(id)).length;
  const isAllVisibleSelected = visibleSessionIds.length > 0 && selectedVisibleCount === visibleSessionIds.length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleSessionIds.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isSomeVisibleSelected;
    }
  }, [isSomeVisibleSelected]);

  useEffect(() => {
    if (!feedbackNotice) return undefined;
    const timer = setTimeout(() => setFeedbackNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [feedbackNotice]);

  const handleToggleSelectAllVisible = () => {
    if (!canDeleteSession || visibleSessionIds.length === 0) return;
    if (isAllVisibleSelected) {
      setSelectedSessionIds([]);
    } else {
      setSelectedSessionIds(visibleSessionIds);
    }
  };

  const handleToggleSelectRow = (sessionId) => {
    if (!canDeleteSession) return;
    setSelectedSessionIds((prev) =>
      prev.includes(sessionId) ? prev.filter((id) => id !== sessionId) : [...prev, sessionId]
    );
  };

  return (
    <div>
      {/* Page Header — sama seperti tampilan Security Book sebelumnya */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 22,
        }}
      >
        <div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem', fontWeight: 700, color: '#0f172a' }}>
            Security Book • Area Monitoring Gedung
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Riwayat pemeriksaan area per lantai dan dokumentasi kondisi tiap titik lokasi
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: 3, borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <button
              type="button"
              onClick={() => setActiveTab('sessions')}
              className="btn btn-sm"
              style={{
                background: activeTab === 'sessions' ? '#ffffff' : 'transparent',
                color: activeTab === 'sessions' ? '#047857' : '#64748b',
                boxShadow: activeTab === 'sessions' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                border: 'none',
                fontWeight: activeTab === 'sessions' ? 600 : 500,
              }}
            >
              <ListChecks size={14} />
              <span>Checklist Pemeriksaan</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('legacy')}
              className="btn btn-sm"
              style={{
                background: activeTab === 'legacy' ? '#ffffff' : 'transparent',
                color: activeTab === 'legacy' ? '#047857' : '#64748b',
                boxShadow: activeTab === 'legacy' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                border: 'none',
                fontWeight: activeTab === 'legacy' ? 600 : 500,
              }}
            >
              <History size={14} />
              <span>Log Patroli Lama</span>
            </button>
          </div>

          {isSecurity && (
            <button
              type="button"
              onClick={handleOpenAddCheckModal}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <PlusCircle size={18} />
              <span>Tambah Pengecekan Area</span>
            </button>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1 (DEFAULT): TABEL RIWAYAT CHECKLIST PEMERIKSAAN */}
      {/* =================================================================== */}
      {activeTab === 'sessions' && (
        <div>
          {/* Banner ringkas jika ada sesi yang sedang berjalan */}
          {isSecurity && inProgressRows.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                padding: '12px 16px',
                marginBottom: 16,
                borderRadius: 10,
                background: '#fffbeb',
                border: '1px solid #fde68a',
              }}
            >
              <div style={{ fontSize: '0.8125rem', color: '#92400e' }}>
                <strong>Sesi Pemeriksaan Berjalan:</strong>{' '}
                {inProgressRows[0].building_name} — {inProgressRows[0].floor} • Petugas: {inProgressRows[0].officer_name} •{' '}
                <strong>
                  {inProgressRows[0].checked_items}/{inProgressRows[0].total_items}
                </strong>{' '}
                lokasi diperiksa
              </div>
              <button
                type="button"
                onClick={() => loadSessionIntoModal(inProgressRows[0].id, true)}
                className="btn btn-primary btn-sm"
              >
                <PlayCircle size={14} />
                <span>Lanjutkan Checklist</span>
              </button>
            </div>
          )}

          {/* Filter Bar */}
          <div className="glass-card" style={{ padding: '18px 20px', marginBottom: 20 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0 }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: 38 }}
                  placeholder="Cari nama petugas, gedung, lokasi, atau uraian pemeriksaan..."
                  value={histSearch}
                  onChange={(e) => {
                    setHistSearch(e.target.value);
                    setHistPage(1);
                  }}
                />
              </div>

              {(histSearch || histBuilding !== 'all' || histFloor !== 'all' || histStatus !== 'all' || histDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setHistSearch('');
                    setHistBuilding('all');
                    setHistFloor('all');
                    setHistStatus('all');
                    setHistDate('');
                    setHistPage(1);
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                >
                  <RotateCcw size={13} />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 12 }}>
              <div>
                <label className="form-label">Gedung</label>
                <select
                  className="form-select"
                  value={histBuilding}
                  onChange={(e) => {
                    const nextBuilding = e.target.value;
                    setHistBuilding(nextBuilding);
                    if (nextBuilding !== 'all' && histFloor !== 'all') {
                      const allowedFloors = getFloorsForBuilding(nextBuilding);
                      if (!allowedFloors.includes(histFloor)) {
                        setHistFloor('all');
                      }
                    }
                    setHistPage(1);
                  }}
                >
                  <option value="all">Semua Gedung</option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label">Lantai</label>
                <select
                  className="form-select"
                  value={histFloor}
                  onChange={(e) => {
                    setHistFloor(e.target.value);
                    setHistPage(1);
                  }}
                >
                  <option value="all">Semua Lantai</option>
                  {historyFloorOptions.map((fl) => (
                    <option key={fl} value={fl}>{fl}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label">Status</label>
                <select
                  className="form-select"
                  value={histStatus}
                  onChange={(e) => {
                    setHistStatus(e.target.value);
                    setHistPage(1);
                  }}
                >
                  <option value="all">Semua Status</option>
                  <option value="Sedang Berjalan">Sedang Berjalan</option>
                  <option value="Selesai">Selesai</option>
                </select>
              </div>

              <div>
                <label className="form-label">Tanggal</label>
                <input
                  type="date"
                  className="form-input"
                  value={histDate}
                  onChange={(e) => {
                    setHistDate(e.target.value);
                    setHistPage(1);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Delete feedback notification */}
          {feedbackNotice && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 14px',
                marginBottom: 14,
                borderRadius: 8,
                fontSize: '0.875rem',
                fontWeight: 500,
                background: feedbackNotice.type === 'success' ? '#ecfdf5' : '#fef2f2',
                color: feedbackNotice.type === 'success' ? '#047857' : '#dc2626',
                border: `1px solid ${feedbackNotice.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {feedbackNotice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{feedbackNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackNotice(null)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit', padding: 2 }}
                aria-label="Tutup notifikasi"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* Bulk action bar above table */}
          {canDeleteSession && (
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
                background: selectedSessionIds.length > 0 ? '#fef2f2' : '#ffffff',
                border: `1px solid ${selectedSessionIds.length > 0 ? '#fecaca' : '#e2e8f0'}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    padding: '3px 10px',
                    borderRadius: 6,
                    background: selectedSessionIds.length > 0 ? '#fee2e2' : '#f1f5f9',
                    color: selectedSessionIds.length > 0 ? '#b91c1c' : '#475569',
                  }}
                >
                  {selectedSessionIds.length} Sesi Dipilih
                </span>
                {selectedSessionIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSelectedSessionIds([])}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.75rem' }}
                  >
                    Batalkan Pilihan
                  </button>
                ) : (
                  <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                    Centang sesi pemeriksaan pada tabel untuk menghapus sekaligus
                    {histPagination.last_page > 1 ? ' (berlaku untuk halaman ini)' : ''}.
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsBulkDeleteOpen(true)}
                disabled={selectedSessionIds.length === 0 || deletingSession}
                className="btn btn-danger btn-sm"
                style={{
                  opacity: selectedSessionIds.length === 0 || deletingSession ? 0.5 : 1,
                  cursor: selectedSessionIds.length === 0 || deletingSession ? 'not-allowed' : 'pointer',
                }}
              >
                <Trash2 size={14} />
                <span>
                  Hapus Terpilih
                  {selectedSessionIds.length > 0 ? ` (${selectedSessionIds.length})` : ''}
                </span>
              </button>
            </div>
          )}

          {/* Sessions Table */}
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  {canDeleteSession && (
                    <th style={{ width: 44, textAlign: 'center' }}>
                      <input
                        ref={selectAllCheckboxRef}
                        type="checkbox"
                        checked={isAllVisibleSelected}
                        onChange={handleToggleSelectAllVisible}
                        disabled={loadingHistory || sessions.length === 0}
                        aria-label="Pilih Semua"
                        title="Pilih Semua sesi pada halaman ini"
                        style={{ width: 16, height: 16, cursor: sessions.length > 0 ? 'pointer' : 'not-allowed', accentColor: '#dc2626' }}
                      />
                    </th>
                  )}
                  <th>ID Sesi</th>
                  <th>Tanggal &amp; Jam Dibuat</th>
                  <th>Gedung &amp; Lantai</th>
                  <th>Nama Petugas Jaga</th>
                  <th>Progres Lokasi</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loadingHistory ? (
                  <tr>
                    <td colSpan={canDeleteSession ? 8 : 7} style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
                      Memuat riwayat sesi pemeriksaan...
                    </td>
                  </tr>
                ) : sessions.length === 0 ? (
                  <tr>
                    <td colSpan={canDeleteSession ? 8 : 7} style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
                      Belum ada sesi pemeriksaan checklist. {isSecurity ? 'Klik "Tambah Pengecekan Area" untuk memulai.' : ''}
                    </td>
                  </tr>
                ) : (
                  sessions.map((sess) => {
                    const pct = sess.total_items > 0 ? Math.round((sess.checked_items / sess.total_items) * 100) : 0;
                    const isSelected = selectedSessionIds.includes(sess.id);
                    return (
                      <tr
                        key={sess.id}
                        style={{
                          background: isSelected ? '#fef2f2' : undefined,
                        }}
                      >
                        {canDeleteSession && (
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectRow(sess.id)}
                              aria-label={`Pilih sesi #${sess.id}`}
                              style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#dc2626' }}
                            />
                          </td>
                        )}
                        <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                          #{sess.id}
                        </td>
                        <td style={{ fontSize: '0.8125rem' }}>
                          <div style={{ fontWeight: 600 }}>
                            {new Date(sess.started_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </div>
                          <div style={{ color: '#047857', fontWeight: 600 }}>
                            {new Date(sess.started_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{sess.building_name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 600 }}>{sess.floor}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{sess.officer_name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Petugas Jaga</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: '#0f172a' }}>
                            {sess.checked_items} / {sess.total_items} Lokasi ({pct}%)
                          </div>
                          <div style={{ width: 120, height: 6, background: '#e2e8f0', borderRadius: 9999, marginTop: 4, overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: '#047857' }} />
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              padding: '3px 9px',
                              borderRadius: 6,
                              background: sess.status === 'Selesai' ? '#ecfdf5' : '#fffbeb',
                              color: sess.status === 'Selesai' ? '#047857' : '#b45309',
                              border: `1px solid ${sess.status === 'Selesai' ? '#a7f3d0' : '#fde68a'}`,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {sess.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'flex-end' }}>
                            {isSecurity && sess.status !== 'Selesai' && (
                              <button
                                type="button"
                                onClick={() => loadSessionIntoModal(sess.id, true)}
                                className="btn btn-primary btn-sm"
                              >
                                <PlayCircle size={13} />
                                <span>Lanjutkan</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenSessionDetail(sess.id)}
                              className="btn btn-secondary btn-sm"
                            >
                              <Eye size={13} />
                              <span>Lihat Detail</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination bar */}
          {histPagination.last_page > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                marginTop: 14,
                padding: '10px 4px',
                fontSize: '0.8125rem',
                color: '#64748b',
              }}
            >
              <div>
                Menampilkan {histPagination.from}–{histPagination.to} dari {histPagination.total} sesi (Halaman{' '}
                {histPagination.current_page} dari {histPagination.last_page})
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  disabled={histPagination.current_page <= 1 || loadingHistory}
                  onClick={() => setHistPage((p) => Math.max(1, p - 1))}
                  className="btn btn-secondary btn-sm"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={histPagination.current_page >= histPagination.last_page || loadingHistory}
                  onClick={() => setHistPage((p) => Math.min(histPagination.last_page, p + 1))}
                  className="btn btn-secondary btn-sm"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: LOG PATROLI LAMA (LEGACY SECURITY_LOGS PRESERVED) */}
      {/* =================================================================== */}
      {activeTab === 'legacy' && (
        <div>
          <div className="glass-card" style={{ padding: '18px 20px', marginBottom: 20 }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0 }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: 38 }}
                  placeholder="Cari deskripsi patroli lama..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {(statusFilter !== 'all' || buildingFilter !== 'all' || areaFilter !== 'all' || dateFilter || search) && (
                <button
                  type="button"
                  onClick={handleResetLegacyFilters}
                  className="btn btn-secondary btn-sm"
                  style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                >
                  <RotateCcw size={13} />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 12 }}>
              <div>
                <label className="form-label">Gedung</label>
                <select
                  className="form-select"
                  value={buildingFilter}
                  onChange={(e) => {
                    setBuildingFilter(e.target.value);
                    setAreaFilter('all');
                  }}
                >
                  <option value="all">Semua Gedung</option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label">Area Kerja</label>
                <select className="form-select" value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)}>
                  <option value="all">Semua Area Kerja</option>
                  {filteredLegacyAreas.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.floor})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label">Status</label>
                <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">Semua Status</option>
                  <option value="Aman">Aman</option>
                  <option value="Perlu Perhatian">Perlu Perhatian</option>
                  <option value="Insiden">Insiden</option>
                </select>
              </div>

              <div>
                <label className="form-label">Tanggal</label>
                <input
                  type="date"
                  className="form-input"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Tanggal & Jam</th>
                  <th>Petugas Security</th>
                  <th>Gedung & Area Kerja</th>
                  <th>Status Kondisi</th>
                  <th>Deskripsi Pengamatan</th>
                  <th>Catatan / Tindak Lanjut</th>
                  <th>Dokumentasi Foto</th>
                </tr>
              </thead>
              <tbody>
                {loadingLogs ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
                      Memuat log patroli...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>
                      Belum ada catatan log patroli lama yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td style={{ fontSize: '0.8125rem' }}>
                        <div style={{ fontWeight: 600 }}>
                          {new Date(log.checked_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        <div style={{ color: '#059669', fontWeight: 600 }}>
                          {new Date(log.checked_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{log.security?.name || 'Security'}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{log.security?.phone || 'Regu Pengamanan'}</div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#047857' }}>
                          {log.area?.building?.name || 'Graha Nusa Tiga'}
                        </div>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{log.area?.name || 'Area Kerja'}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{log.area?.floor}</div>
                      </td>
                      <td>
                        <StatusBadge status={log.status} />
                      </td>
                      <td style={{ maxWidth: 260, fontSize: '0.875rem' }}>{log.description}</td>
                      <td style={{ maxWidth: 200, fontSize: '0.8125rem', color: '#475569' }}>{log.notes || '-'}</td>
                      <td>
                        {log.photo_url ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModal({
                                isOpen: true,
                                src: log.photo_url,
                                title: `Inspeksi ${log.area?.name} (${log.status})`,
                              })
                            }
                            className="btn btn-secondary btn-sm"
                          >
                            <Eye size={13} />
                            <span>Lihat Foto</span>
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>-</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL TAMBAH PENGECEKAN AREA (STEP 1 SETUP -> STEP 2 TO-DO CHECKLIST) */}
      {/* =================================================================== */}
      {isChecklistModalOpen && isSecurity && (
        <div className="modal-overlay" onClick={handleCloseChecklistModal}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: activeSession ? 880 : 580,
              width: '95vw',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Modal Header */}
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: '#ecfdf5',
                    color: '#047857',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a' }}>
                    {activeSession
                      ? `Checklist Security Book #${activeSession.id}`
                      : 'Tambah Pengecekan Area'}
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {activeSession
                      ? `${activeSession.building_name} • ${activeSession.floor} • Petugas: ${activeSession.officer_name}`
                      : 'Isi gedung, lantai, dan nama petugas jaga'}
                  </div>
                </div>
              </div>
              <button type="button" onClick={handleCloseChecklistModal} className="btn btn-secondary btn-sm">
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="modal-body" style={{ overflowY: 'auto', flex: 1 }}>
              {loadingSession ? (
                <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                  Memuat daftar checklist lokasi...
                </div>
              ) : !activeSession ? (
                /* STEP 1: PILIH GEDUNG, LANTAI & SHIFT */
                <form id="start-checklist-form" onSubmit={handleStartSession}>
                  {checklistError && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 14px',
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        borderRadius: 8,
                        color: '#b91c1c',
                        fontSize: '0.8125rem',
                        marginBottom: 16,
                      }}
                    >
                      <AlertCircle size={16} />
                      <span>{checklistError}</span>
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label">
                      Gedung yang Diperiksa <span className="required">*</span>
                    </label>
                    <select
                      className="form-select"
                      value={selectedBuildingId}
                      onChange={(e) => {
                        const nextBuildingId = e.target.value;
                        setSelectedBuildingId(nextBuildingId);
                        const nextFloors = getFloorsForBuilding(nextBuildingId);
                        setSelectedFloor((prevFloor) =>
                          nextFloors.some((fl) => fl.toLowerCase() === String(prevFloor || '').toLowerCase())
                            ? prevFloor
                            : nextFloors[0] || ''
                        );
                      }}
                      required
                    >
                      <option value="">-- Pilih Gedung --</option>
                      {buildings.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Lantai yang Diperiksa <span className="required">*</span>
                    </label>
                    <select
                      className="form-select"
                      value={selectedFloor}
                      onChange={(e) => setSelectedFloor(e.target.value)}
                      disabled={!selectedBuildingId || modalFloorOptions.length === 0}
                      required
                    >
                      {!selectedBuildingId ? (
                        <option value="">-- Pilih Gedung Terlebih Dahulu --</option>
                      ) : modalFloorOptions.length === 0 ? (
                        <option value="">-- Belum ada lantai aktif pada gedung ini --</option>
                      ) : (
                        modalFloorOptions.map((fl) => (
                          <option key={fl} value={fl}>{fl}</option>
                        ))
                      )}
                    </select>
                    {selectedBuildingId && modalFloorOptions.length === 0 && (
                      <div style={{ fontSize: '0.75rem', color: '#dc2626', marginTop: 4 }}>
                        Belum ada data lantai aktif untuk gedung ini di Master Data Lantai Gedung.
                      </div>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      Nama Petugas Jaga <span className="required">*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <User size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
                      <select
                        className="form-select"
                        style={{ paddingLeft: 38 }}
                        value={officerName}
                        onChange={(e) => setOfficerName(e.target.value)}
                        required
                      >
                        <option value="">-- Pilih Nama Petugas Jaga --</option>
                        {officers.map((of) => (
                          <option key={of.id} value={of.name}>
                            {of.name}{of.position ? ` — ${of.position}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    {officers.length === 0 && (
                      <div style={{ fontSize: '0.75rem', color: '#b45309', marginTop: 4 }}>
                        Belum ada daftar petugas aktif di Master Security. Silakan tambahkan melalui akun Super Admin.
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      padding: '12px 14px',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: 8,
                      fontSize: '0.8125rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', fontWeight: 700, color: '#047857', marginBottom: 4 }}>
                      <Clock size={14} />
                      <span>Tanggal &amp; Jam Dibuat (Otomatis)</span>
                    </div>
                    <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.875rem' }}>
                      {formatAutoDateTime(liveClock)}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                      Tanggal dan jam pembuatan tercatat otomatis saat pemeriksaan dimulai.
                    </div>
                  </div>
                </form>
              ) : (
                /* STEP 2: DAFTAR TO-DO LIST LOKASI */
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Progress Bar & Info Petugas */}
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a' }}>
                        Progres: {progressChecked} dari {progressTotal} lokasi sudah diperiksa
                      </span>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#047857' }}>
                        {progressPercent}%
                      </span>
                    </div>
                    <div style={{ width: '100%', height: 9, background: '#e2e8f0', borderRadius: 9999, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${progressPercent}%`,
                          height: '100%',
                          background: '#047857',
                          transition: 'width 0.25s ease',
                        }}
                      />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 8 }}>
                      Petugas: <strong>{activeSession.officer_name}</strong> • Pilih kondisi lokasi dan klik <strong>Simpan &amp; Lanjut</strong> untuk menandai lokasi sebagai <strong>Sudah Diperiksa</strong>.
                    </div>
                  </div>

                  {/* Checklist Items */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {(activeSession.items || []).map((item, idx) => {
                      const isExpanded = expandedItemId === item.id;
                      const isLocked = activeSession.status === 'Selesai';
                      const hasDesc = Boolean((draftDescriptions[item.id] ?? item.description ?? '').trim());
                      const photoCount = item.photos?.length || 0;

                      return (
                        <div
                          key={item.id}
                          style={{
                            borderRadius: 8,
                            overflow: 'hidden',
                            border: isExpanded
                              ? '1px solid #047857'
                              : item.is_checked
                                ? '1px solid #bbf7d0'
                                : '1px solid #e2e8f0',
                            background: '#ffffff',
                          }}
                        >
                          {/* Row Header */}
                          <div
                            onClick={() => setExpandedItemId(isExpanded ? null : item.id)}
                            style={{
                              padding: '12px 14px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              cursor: 'pointer',
                              background: item.is_checked ? '#f0fdf4' : '#ffffff',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                              <span
                                aria-hidden="true"
                                style={{
                                  padding: 2,
                                  color: item.is_checked ? '#047857' : '#94a3b8',
                                  display: 'flex',
                                  alignItems: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                {item.is_checked ? <CheckSquare size={20} /> : <Square size={20} />}
                              </span>

                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: '0.9375rem', color: item.is_checked ? '#065f46' : '#0f172a' }}>
                                  {idx + 1}. {item.location_name}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 3 }}>
                                  <span
                                    style={{
                                      fontSize: '0.6875rem',
                                      fontWeight: 600,
                                      padding: '1px 7px',
                                      borderRadius: 4,
                                      background: item.is_checked ? '#dcfce7' : '#f1f5f9',
                                      color: item.is_checked ? '#166534' : '#475569',
                                    }}
                                  >
                                    {item.is_checked ? 'Sudah Diperiksa' : 'Belum Diperiksa'}
                                  </span>

                                  {(() => {
                                    const condMeta = getConditionMeta(item.condition_status);
                                    if (!condMeta) return null;
                                    return (
                                      <span
                                        style={{
                                          fontSize: '0.6875rem',
                                          fontWeight: 700,
                                          padding: '1px 8px',
                                          borderRadius: 4,
                                          background: condMeta.badgeBg,
                                          color: condMeta.color,
                                          border: `1px solid ${condMeta.activeBorder}`,
                                        }}
                                      >
                                        {condMeta.label}
                                      </span>
                                    );
                                  })()}

                                  {hasDesc && (
                                    <span style={{ fontSize: '0.6875rem', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                      <FileText size={12} />
                                      <span>Uraian terisi</span>
                                    </span>
                                  )}

                                  {photoCount > 0 && (
                                    <span style={{ fontSize: '0.6875rem', color: '#0369a1', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                      <Camera size={12} />
                                      <span>{photoCount} Foto</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                              <span style={{ fontSize: '0.75rem', fontWeight: 500 }}>
                                {isExpanded ? 'Tutup' : 'Isi Detail'}
                              </span>
                              {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            </div>
                          </div>

                          {/* Expanded Location Detail */}
                          {isExpanded && (
                            <div
                              style={{
                                padding: '14px 16px',
                                borderTop: '1px solid #e2e8f0',
                                background: '#ffffff',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 14,
                              }}
                            >
                              {/* A. Auto Status Indicator (managed by system upon Simpan Pemeriksaan) */}
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: 8,
                                  padding: '9px 12px',
                                  borderRadius: 8,
                                  background: item.is_checked ? '#f0fdf4' : '#f8fafc',
                                  border: `1px solid ${item.is_checked ? '#bbf7d0' : '#e2e8f0'}`,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8125rem', fontWeight: 600, color: item.is_checked ? '#065f46' : '#475569' }}>
                                  {item.is_checked ? (
                                    <CheckCircle2 size={16} style={{ color: '#047857', flexShrink: 0 }} />
                                  ) : (
                                    <Clock size={16} style={{ color: '#64748b', flexShrink: 0 }} />
                                  )}
                                  <span>
                                    {item.is_checked
                                      ? `Sudah Diperiksa${item.checked_by_name ? ` oleh ${item.checked_by_name}` : ''}`
                                      : 'Belum Diperiksa — Pilih kondisi lalu klik Simpan & Lanjut'}
                                  </span>
                                </div>

                                {item.is_checked && item.checked_at && (
                                  <span style={{ fontSize: '0.75rem', color: '#047857', fontWeight: 500 }}>
                                    Pukul{' '}
                                    {new Date(item.checked_at).toLocaleTimeString('id-ID', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}{' '}
                                    WIB
                                  </span>
                                )}
                              </div>

                              {/* A2. Checklist Status Kondisi (Aman / Perlu Perhatian / Insiden) */}
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                  <label className="form-label" style={{ marginBottom: 0 }}>
                                    Status Kondisi ({item.location_name}) <span className="required">*</span>
                                  </label>
                                  <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                    Aman (uraian opsional) • Perlu Perhatian / Insiden (uraian wajib)
                                  </span>
                                </div>
                                <div
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
                                    gap: 8,
                                  }}
                                >
                                  {CONDITION_OPTIONS.map((opt) => {
                                    const selected = item.condition_status === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        disabled={isLocked}
                                        onClick={() => handleSelectItemCondition(item, opt.value)}
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 8,
                                          padding: '9px 12px',
                                          borderRadius: 8,
                                          border: `1.5px solid ${selected ? opt.activeBorder : opt.idleBorder}`,
                                          background: selected ? opt.activeBg : opt.idleBg,
                                          color: selected ? opt.color : '#475569',
                                          fontWeight: selected ? 700 : 500,
                                          fontSize: '0.8125rem',
                                          cursor: isLocked ? 'default' : 'pointer',
                                          transition: 'all 0.15s ease',
                                          textAlign: 'left',
                                        }}
                                      >
                                        {selected ? (
                                          <CheckSquare size={17} style={{ color: opt.color, flexShrink: 0 }} />
                                        ) : (
                                          <Square size={17} style={{ color: '#94a3b8', flexShrink: 0 }} />
                                        )}
                                        <span>{opt.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* B. Uraian */}
                              <div className="form-group" style={{ marginBottom: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                  <label className="form-label" style={{ marginBottom: 0 }}>
                                    Uraian Pemeriksaan ({item.location_name}){' '}
                                    {item.condition_status === 'Perlu Perhatian' || item.condition_status === 'Insiden' ? (
                                      <span className="required">* (Wajib diisi)</span>
                                    ) : (
                                      <span style={{ fontWeight: 400, color: '#64748b' }}>(Opsional jika Aman)</span>
                                    )}
                                  </label>
                                  {savedNoticeId === item.id && (
                                    <span style={{ fontSize: '0.75rem', color: '#047857', fontWeight: 600 }}>
                                      Pemeriksaan tersimpan &amp; Sudah Diperiksa
                                    </span>
                                  )}
                                </div>
                                <textarea
                                  className="form-textarea"
                                  rows={3}
                                  disabled={isLocked}
                                  placeholder={
                                    item.condition_status === 'Perlu Perhatian' || item.condition_status === 'Insiden'
                                      ? `Wajib tuliskan detail temuan/kejadian pada ${item.location_name}...`
                                      : `Tuliskan kondisi aktual ${item.location_name} (contoh: Kondisi pintu tertutup / Area aman terkendali / APAR tersedia baik...)`
                                  }
                                  value={draftDescriptions[item.id] ?? ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDraftDescriptions((prev) => ({
                                      ...prev,
                                      [item.id]: val,
                                    }));
                                    if (val.trim()) {
                                      setItemErrors((prev) => {
                                        if (!prev[item.id]) return prev;
                                        const next = { ...prev };
                                        delete next[item.id];
                                        return next;
                                      });
                                    }
                                  }}
                                  onBlur={() => handleSaveDraftDescription(item)}
                                />
                              </div>

                              {/* C. Foto Dokumentasi (Multi-Foto) */}
                              <div>
                                <label className="form-label" style={{ display: 'block', marginBottom: 8 }}>
                                  Foto Dokumentasi ({item.location_name}) — {photoCount} Foto
                                </label>

                                {photoCount > 0 && (
                                  <div
                                    style={{
                                      display: 'grid',
                                      gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                                      gap: 8,
                                      marginBottom: 10,
                                    }}
                                  >
                                    {item.photos.map((photo, pIdx) => (
                                      <div
                                        key={photo.id}
                                        style={{
                                          position: 'relative',
                                          borderRadius: 8,
                                          overflow: 'hidden',
                                          border: '1px solid #cbd5e1',
                                          background: '#f8fafc',
                                          aspectRatio: '4 / 3',
                                        }}
                                      >
                                        <img
                                          src={photo.photo_url}
                                          alt={`${item.location_name} #${pIdx + 1}`}
                                          onClick={() =>
                                            setPhotoModal({
                                              isOpen: true,
                                              src: photo.photo_url,
                                              title: `${item.location_name} — Foto ${pIdx + 1}`,
                                            })
                                          }
                                          style={{
                                            width: '100%',
                                            height: '100%',
                                            objectFit: 'cover',
                                            cursor: 'pointer',
                                            display: 'block',
                                          }}
                                        />
                                        {!isLocked && (
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteItemPhoto(item.id, photo.id)}
                                            title="Hapus foto"
                                            style={{
                                              position: 'absolute',
                                              top: 4,
                                              right: 4,
                                              width: 22,
                                              height: 22,
                                              borderRadius: '50%',
                                              background: 'rgba(15, 23, 42, 0.75)',
                                              color: '#ffffff',
                                              border: 'none',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              cursor: 'pointer',
                                            }}
                                          >
                                            <Trash2 size={11} />
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {!isLocked && (
                                  <div>
                                    {uploadingPhotoItemId === item.id && (
                                      <div style={{ fontSize: '0.8125rem', color: '#047857', fontWeight: 600, marginBottom: 6 }}>
                                        Mengunggah foto dokumentasi...
                                      </div>
                                    )}
                                    <CameraCapture
                                      resetAfterCapture={true}
                                      multiple={true}
                                      value=""
                                      onChange={(dataUrl) => handleUploadItemPhoto(item.id, dataUrl)}
                                      placeholderText={`Ambil foto atau unggah gambar untuk ${item.location_name}`}
                                    />
                                  </div>
                                )}
                              </div>

                              {!isLocked && (
                                <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                  {itemErrors[item.id] && (
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        padding: '8px 12px',
                                        borderRadius: 8,
                                        background: '#fef2f2',
                                        border: '1px solid #fecaca',
                                        color: '#b91c1c',
                                        fontSize: '0.78rem',
                                        fontWeight: 500,
                                      }}
                                    >
                                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                                      <span>{itemErrors[item.id]}</span>
                                    </div>
                                  )}

                                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveInspection(item, idx, { goNext: true })}
                                      disabled={savingItemId === item.id}
                                      className="btn btn-primary btn-sm"
                                    >
                                      <span>
                                        {savingItemId === item.id
                                          ? 'Menyimpan...'
                                          : idx + 1 < (activeSession.items?.length || 0)
                                          ? 'Simpan & Lanjut'
                                          : 'Simpan & Tutup Detail'}
                                      </span>
                                      <ArrowRight size={14} />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            {activeSession && activeSession.status !== 'Selesai' && incompleteLocationsCount > 0 && (
              <div
                style={{
                  padding: '9px 20px',
                  background: '#fffbeb',
                  borderTop: '1px solid #fde68a',
                  color: '#92400e',
                  fontSize: '0.78rem',
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0, color: '#d97706' }} />
                <span>
                  Masih terdapat <strong>{incompleteLocationsCount} lokasi</strong> yang belum diperiksa. Silakan selesaikan seluruh checklist sebelum mengakhiri pemeriksaan.
                </span>
              </div>
            )}
            <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              {!activeSession ? (
                <>
                  <button type="button" onClick={handleCloseChecklistModal} className="btn btn-secondary">
                    Batal
                  </button>
                  <button
                    type="submit"
                    form="start-checklist-form"
                    className="btn btn-primary"
                    disabled={startingSession || !selectedBuildingId || !selectedFloor}
                  >
                    <PlusCircle size={16} />
                    <span>{startingSession ? 'Menyiapkan...' : selectedFloor ? `Mulai Checklist (${selectedFloor})` : 'Mulai Checklist'}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleCloseChecklistModal}
                    disabled={savingTempDrafts}
                    className="btn btn-secondary"
                  >
                    {savingTempDrafts ? 'Menyimpan...' : 'Simpan & Tutup Sementara'}
                  </button>
                  {activeSession.status !== 'Selesai' && (
                    <button
                      type="button"
                      onClick={handleCompleteSession}
                      disabled={completingSession || incompleteLocationsCount > 0}
                      className="btn btn-success"
                      style={{
                        opacity: incompleteLocationsCount > 0 ? 0.55 : 1,
                        cursor: incompleteLocationsCount > 0 ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <CheckCircle2 size={16} />
                      <span>{completingSession ? 'Menyimpan...' : 'Selesaikan Pemeriksaan'}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DETAIL SESI PEMERIKSAAN MODAL (ADMIN, PIMPINAN & SECURITY) */}
      {/* =================================================================== */}
      {detailModal.isOpen && (
        <div className="modal-overlay" onClick={() => setDetailModal({ isOpen: false, loading: false, session: null })}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 880, width: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
          >
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a' }}>
                  Detail Pemeriksaan Security Book {detailModal.session ? `#${detailModal.session.id}` : ''}
                </h3>
                {detailModal.session && (
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                    {detailModal.session.building_name} • {detailModal.session.floor} • Petugas: {detailModal.session.officer_name}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailModal({ isOpen: false, loading: false, session: null })}
                className="btn btn-secondary btn-sm"
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ overflowY: 'auto', flex: 1 }}>
              {detailModal.loading ? (
                <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                  Memuat detail lokasi dan foto dokumentasi...
                </div>
              ) : detailModal.session ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                      gap: 12,
                      padding: 14,
                      borderRadius: 8,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      fontSize: '0.8125rem',
                    }}
                  >
                    <div>
                      <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Gedung & Lantai</div>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>
                        {detailModal.session.building_name} ({detailModal.session.floor})
                      </div>
                    </div>
                    <div>
                      <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Nama Petugas Jaga</div>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>
                        {detailModal.session.officer_name}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Tanggal &amp; Jam Dibuat</div>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>
                        {new Date(detailModal.session.started_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      {detailModal.session.completed_at && (
                        <div style={{ fontSize: '0.75rem', color: '#047857' }}>
                          Selesai:{' '}
                          {new Date(detailModal.session.completed_at).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </div>
                    <div>
                      <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Progres Pemeriksaan</div>
                      <div style={{ fontWeight: 700, color: '#047857' }}>
                        {detailModal.session.checked_items} / {detailModal.session.total_items} Lokasi
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {(detailModal.session.items || []).map((it, idx) => (
                      <div
                        key={it.id}
                        style={{
                          padding: 14,
                          borderRadius: 8,
                          border: `1px solid ${it.is_checked ? '#bbf7d0' : '#e2e8f0'}`,
                          background: it.is_checked ? '#f0fdf4' : '#ffffff',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {it.is_checked ? (
                              <CheckSquare size={18} style={{ color: '#047857' }} />
                            ) : (
                              <Square size={18} style={{ color: '#94a3b8' }} />
                            )}
                            <div>
                              <span style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#0f172a' }}>
                                {idx + 1}. {it.location_name}
                              </span>
                              {it.is_checked && it.checked_at && (
                                <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 1 }}>
                                  Diperiksa {new Date(it.checked_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                                  {it.checked_by_name ? ` • ${it.checked_by_name}` : ''}
                                </div>
                              )}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                padding: '2px 8px',
                                borderRadius: 4,
                                background: it.is_checked ? '#dcfce7' : '#f1f5f9',
                                color: it.is_checked ? '#166534' : '#475569',
                              }}
                            >
                              {it.is_checked ? 'Sudah Diperiksa' : 'Belum Diperiksa'}
                            </span>
                            {(() => {
                              const condMeta = getConditionMeta(it.condition_status);
                              if (!condMeta) return null;
                              return (
                                <span
                                  style={{
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    padding: '2px 8px',
                                    borderRadius: 4,
                                    background: condMeta.badgeBg,
                                    color: condMeta.color,
                                    border: `1px solid ${condMeta.activeBorder}`,
                                  }}
                                >
                                  {condMeta.label}
                                </span>
                              );
                            })()}
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: '0.8125rem',
                            color: it.description ? '#1e293b' : '#94a3b8',
                            fontStyle: it.description ? 'normal' : 'italic',
                            background: '#ffffff',
                            padding: '8px 10px',
                            borderRadius: 6,
                            border: '1px solid #e2e8f0',
                            whiteSpace: 'pre-line',
                          }}
                        >
                          {it.description || 'Tidak ada uraian kondisi yang dicatat.'}
                        </div>

                        {it.photos && it.photos.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                            {it.photos.map((p, pIdx) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  setPhotoModal({
                                    isOpen: true,
                                    src: p.photo_url,
                                    title: `${it.location_name} — Foto ${pIdx + 1}`,
                                  })
                                }
                                style={{
                                  width: 84,
                                  height: 64,
                                  borderRadius: 6,
                                  overflow: 'hidden',
                                  border: '1px solid #cbd5e1',
                                  padding: 0,
                                  cursor: 'pointer',
                                  background: '#ffffff',
                                }}
                                title="Klik untuk memperbesar foto"
                              >
                                <img
                                  src={p.photo_url}
                                  alt={`${it.location_name} ${pIdx + 1}`}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                onClick={() => setDetailModal({ isOpen: false, loading: false, session: null })}
                className="btn btn-secondary"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Modal */}
      <ImageModal
        isOpen={photoModal.isOpen}
        onClose={() => setPhotoModal({ isOpen: false, src: '', title: '' })}
        src={photoModal.src}
        title={photoModal.title}
      />

      {/* Bulk Delete Sessions Confirmation */}
      <ConfirmationDialog
        isOpen={isBulkDeleteOpen}
        onClose={() => !deletingSession && setIsBulkDeleteOpen(false)}
        onConfirm={handleBulkDeleteSessions}
        title="Hapus Sesi Pemeriksaan?"
        message={`Apakah Anda yakin ingin menghapus ${selectedSessionIds.length} sesi pemeriksaan yang dipilih? Seluruh data checklist, uraian, dan foto dokumentasi yang terkait dengan sesi tersebut juga akan dihapus.`}
        confirmType="danger"
        confirmText="Ya, Hapus"
        isLoading={deletingSession}
      />
    </div>
  );
};

export default SecurityBookPage;
