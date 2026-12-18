import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConfirmationDialog from '../components/ConfirmationDialog';
import { Building, Building2, Plus, Edit2, Trash2, CheckCircle2, XCircle, Search, AlertCircle, X, Layers } from 'lucide-react';

const MasterAreasPage = () => {
  const { isAdmin } = useAuth();
  const [areas, setAreas] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [floors, setFloors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [selectedAreaIds, setSelectedAreaIds] = useState([]);
  const selectAllCheckboxRef = useRef(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState(null);
  const [formData, setFormData] = useState({
    building_id: '',
    name: '',
    floor: '',
    description: '',
    active: true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Bulk Delete State
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState(null);

  const fetchBuildingsAndFloors = async () => {
    try {
      const [bRes, fRes] = await Promise.all([
        api.get('/buildings', { params: { active_only: true } }),
        api.get('/floors', { params: { active_only: true } }),
      ]);
      setBuildings(bRes.data || []);
      setFloors(fRes.data || []);
    } catch (err) {
      console.error('Gagal mengambil daftar gedung dan lantai:', err);
    }
  };

  const fetchAreas = async () => {
    try {
      setLoading(true);
      const params = {
        search: search || undefined,
        building_id: buildingFilter !== 'all' ? buildingFilter : undefined,
        floor: floorFilter !== 'all' ? floorFilter : undefined,
      };
      const res = await api.get('/areas', { params });
      setAreas(res.data || []);
      setSelectedAreaIds([]);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBuildingsAndFloors();
  }, []);

  useEffect(() => {
    fetchAreas();
  }, [search, buildingFilter, floorFilter]);

  const getFloorsForBuilding = (bId) => {
    if (!bId) return [];
    return floors.filter((f) => String(f.building_id) === String(bId));
  };

  const handleOpenAdd = () => {
    const defaultBuildingId =
      buildingFilter !== 'all'
        ? buildingFilter
        : String(buildings.find((b) => b.name?.toLowerCase().includes('agro plaza'))?.id || buildings[0]?.id || '');
    const availableFloors = getFloorsForBuilding(defaultBuildingId);
    setEditingArea(null);
    setFormData({
      building_id: defaultBuildingId,
      name: '',
      floor: floorFilter !== 'all' ? floorFilter : (availableFloors[0]?.name || ''),
      description: '',
      active: true,
    });
    setError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (area) => {
    const bId = String(area.building_id || area.building?.id || (buildings.find(b => b.name?.toLowerCase().includes('graha nusa tiga'))?.id || buildings[0]?.id || ''));
    setEditingArea(area);
    setFormData({
      building_id: bId,
      name: area.name,
      floor: area.floor,
      description: area.description || '',
      active: area.active,
    });
    setError('');
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editingArea) {
        await api.put(`/areas/${editingArea.id}`, formData);
      } else {
        await api.post('/areas', formData);
      }
      setIsModalOpen(false);
      fetchAreas();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan data area.');
    } finally {
      setSaving(false);
    }
  };

  const visibleAreaIds = areas.map((a) => a.id);
  const selectedVisibleCount = visibleAreaIds.filter((id) => selectedAreaIds.includes(id)).length;
  const isAllVisibleSelected = visibleAreaIds.length > 0 && selectedVisibleCount === visibleAreaIds.length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleAreaIds.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isSomeVisibleSelected;
    }
  }, [isSomeVisibleSelected]);

  const handleToggleSelectAll = () => {
    if (!isAdmin || visibleAreaIds.length === 0) return;
    if (isAllVisibleSelected) {
      setSelectedAreaIds([]);
    } else {
      setSelectedAreaIds(visibleAreaIds);
    }
  };

  const handleToggleSelectRow = (areaId) => {
    if (!isAdmin) return;
    setSelectedAreaIds((prev) =>
      prev.includes(areaId) ? prev.filter((id) => id !== areaId) : [...prev, areaId]
    );
  };

  const handleBulkDelete = async () => {
    if (!isAdmin || selectedAreaIds.length === 0) return;
    setDeleting(true);
    try {
      const res = await api.post('/areas/bulk-delete', { ids: selectedAreaIds }, { timeout: 60000 });
      const blocked = res.data?.blocked_areas || [];

      setIsBulkDeleteOpen(false);
      setSelectedAreaIds([]);
      await fetchAreas();

      setFeedbackNotice({
        type: blocked.length > 0 ? 'warning' : 'success',
        text: res.data?.message || 'Data area / ruangan terpilih berhasil dihapus.',
        blockedAreas: blocked,
      });
    } catch (err) {
      const data = typeof err.response?.data === 'object' && err.response?.data !== null ? err.response.data : {};
      const blocked = data.blocked_areas || [];

      let errorText = data.message;
      if (!errorText) {
        if (err.code === 'ECONNABORTED') {
          errorText = 'Permintaan memakan waktu terlalu lama (timeout). Silakan coba lagi.';
        } else if (!err.response) {
          errorText = 'Tidak dapat terhubung ke server API. Periksa koneksi internet Anda.';
        } else {
          errorText = `Gagal menghapus data area / ruangan yang dipilih (HTTP ${err.response.status}).`;
        }
      }

      setIsBulkDeleteOpen(false);
      setSelectedAreaIds([]);
      setFeedbackNotice({
        type: blocked.length > 0 ? 'warning' : 'error',
        text: errorText,
        blockedAreas: blocked,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeactivateBlockedAreas = async () => {
    const activeBlockedIds = (feedbackNotice?.blockedAreas || [])
      .filter((a) => a.active)
      .map((a) => a.id);

    if (!isAdmin || activeBlockedIds.length === 0) return;
    setDeactivating(true);
    try {
      const res = await api.post('/areas/bulk-deactivate', { ids: activeBlockedIds }, { timeout: 60000 });
      await fetchAreas();
      setFeedbackNotice({
        type: 'success',
        text: res.data?.message || 'Area terpakai berhasil dinonaktifkan (soft delete).',
        blockedAreas: [],
      });
    } catch (err) {
      const data = typeof err.response?.data === 'object' && err.response?.data !== null ? err.response.data : {};
      setFeedbackNotice({
        type: 'error',
        text: data.message || `Gagal menonaktifkan area terpakai${err.response ? ` (HTTP ${err.response.status})` : ''}.`,
        blockedAreas: [],
      });
    } finally {
      setDeactivating(false);
    }
  };

  return (
    <div>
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
            Master Data Area & Lantai Gedung
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Daftar checkpoint monitoring dan destinasi kunjungan tamu perusahaan holding
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/admin/floors" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={16} />
            <span>Master Lantai</span>
          </Link>
          <button onClick={handleOpenAdd} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Plus size={16} />
            <span>Tambah Area Baru</span>
          </button>
        </div>
      </div>

      {/* Filter / Search */}
      <div className="glass-card" style={{ padding: '14px 20px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '2 1 220px', minWidth: 0 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: 38 }}
              placeholder="Cari nama area, lantai, gedung..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ flex: '1 1 180px', minWidth: 0 }}>
            <select
              className="form-select"
              value={buildingFilter}
              onChange={(e) => {
                setBuildingFilter(e.target.value);
                setFloorFilter('all');
              }}
            >
              <option value="all">Semua Gedung</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div style={{ flex: '1 1 160px', minWidth: 0 }}>
            <select
              className="form-select"
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
            >
              <option value="all">Semua Lantai</option>
              {Array.from(
                new Set(
                  (buildingFilter !== 'all'
                    ? floors.filter((f) => String(f.building_id) === String(buildingFilter))
                    : floors
                  ).map((f) => f.name)
                )
              ).map((floorName) => (
                <option key={floorName} value={floorName}>{floorName}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Feedback Notification */}
      {feedbackNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '12px 16px',
            marginBottom: 14,
            borderRadius: 10,
            fontSize: '0.875rem',
            background:
              feedbackNotice.type === 'success'
                ? '#ecfdf5'
                : feedbackNotice.type === 'warning'
                  ? '#fffbeb'
                  : '#fef2f2',
            color:
              feedbackNotice.type === 'success'
                ? '#047857'
                : feedbackNotice.type === 'warning'
                  ? '#92400e'
                  : '#dc2626',
            border: `1px solid ${feedbackNotice.type === 'success'
                ? '#a7f3d0'
                : feedbackNotice.type === 'warning'
                  ? '#fde68a'
                  : '#fecaca'
              }`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 240 }}>
            {feedbackNotice.type === 'success' ? (
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <div>
              <div style={{ fontWeight: 600 }}>{feedbackNotice.text}</div>
              {feedbackNotice.blockedAreas?.some((a) => a.active) && (
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8125rem' }}>
                    Riwayat pemeriksaan lama tetap dipertahankan. Anda dapat menonaktifkan area tersebut sebagai pengganti hapus permanen:
                  </span>
                  <button
                    type="button"
                    onClick={handleDeactivateBlockedAreas}
                    disabled={deactivating}
                    className="btn btn-secondary btn-sm"
                    style={{ borderColor: '#f59e0b', color: '#92400e', background: '#ffffff' }}
                  >
                    {deactivating ? 'Menonaktifkan...' : 'Nonaktifkan Area Terpakai'}
                  </button>
                </div>
              )}
            </div>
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

      {/* Bulk Action Bar above Table */}
      {isAdmin && (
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
            background: selectedAreaIds.length > 0 ? '#fef2f2' : '#ffffff',
            border: `1px solid ${selectedAreaIds.length > 0 ? '#fecaca' : '#e2e8f0'}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.8125rem',
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 6,
                background: selectedAreaIds.length > 0 ? '#fee2e2' : '#f1f5f9',
                color: selectedAreaIds.length > 0 ? '#b91c1c' : '#475569',
              }}
            >
              {selectedAreaIds.length} Data Dipilih
            </span>
            {selectedAreaIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedAreaIds([])}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem' }}
              >
                Batalkan Pilihan
              </button>
            ) : (
              <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                Centang data area atau ruangan pada tabel untuk menghapus sekaligus.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsBulkDeleteOpen(true)}
            disabled={selectedAreaIds.length === 0 || deleting}
            className="btn btn-danger btn-sm"
            style={{
              opacity: selectedAreaIds.length === 0 || deleting ? 0.5 : 1,
              cursor: selectedAreaIds.length === 0 || deleting ? 'not-allowed' : 'pointer',
            }}
          >
            <Trash2 size={14} />
            <span>
              Hapus Terpilih
              {selectedAreaIds.length > 0 ? ` (${selectedAreaIds.length})` : ''}
            </span>
          </button>
        </div>
      )}

      {/* Table */}
      <div className="table-container">
        <table className="custom-table">
          <thead>
            <tr>
              {isAdmin && (
                <th style={{ width: 44, textAlign: 'center' }}>
                  <input
                    ref={selectAllCheckboxRef}
                    type="checkbox"
                    checked={isAllVisibleSelected}
                    onChange={handleToggleSelectAll}
                    disabled={loading || areas.length === 0}
                    aria-label="Pilih Semua"
                    title="Pilih Semua data pada halaman ini"
                    style={{ width: 16, height: 16, cursor: areas.length > 0 ? 'pointer' : 'not-allowed', accentColor: '#dc2626' }}
                  />
                </th>
              )}
              <th style={{ width: 50 }}>No</th>
              <th>Nama Area / Ruangan</th>
              <th>Gedung</th>
              <th>Lantai</th>
              <th>Deskripsi / Fungsi</th>
              <th>Status Aktif</th>
              <th style={{ textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Memuat master area...
                </td>
              </tr>
            ) : areas.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Belum ada area gedung yang terdaftar.
                </td>
              </tr>
            ) : (
              areas.map((area, idx) => {
                const isSelected = selectedAreaIds.includes(area.id);
                return (
                  <tr key={area.id} style={{ background: isSelected ? '#fef2f2' : undefined }}>
                    {isAdmin && (
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectRow(area.id)}
                          aria-label={`Pilih ${area.name}`}
                          style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#dc2626' }}
                        />
                      </td>
                    )}
                    <td style={{ fontWeight: 600, color: '#94a3b8' }}>{idx + 1}</td>
                    <td style={{ fontWeight: 600, color: '#0f172a' }}>{area.name}</td>
                    <td>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontWeight: 600,
                        fontSize: '0.8125rem',
                        color: '#1e40af',
                        background: '#eff6ff',
                        padding: '2px 8px',
                        borderRadius: 4
                      }}>
                        <Building2 size={13} style={{ color: '#2563eb' }} />
                        <span>{area.building?.name || 'Graha Nusa Tiga'}</span>
                      </span>
                    </td>
                    <td>
                      <span style={{ color: '#0284c7', fontWeight: 600 }}>{area.floor}</span>
                    </td>
                    <td style={{ fontSize: '0.8125rem', color: '#475569' }}>{area.description || '-'}</td>
                    <td>
                      {area.active ? (
                        <span className="badge badge-aman">Aktif</span>
                      ) : (
                        <span className="badge badge-selesai">Non-aktif</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          onClick={() => handleOpenEdit(area)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 8px' }}
                          title="Edit Area"
                        >
                          <Edit2 size={13} />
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

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                {editingArea ? 'Edit Area Monitoring' : 'Tambah Area Monitoring Baru'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="btn btn-secondary btn-sm">✕</button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                {error && (
                  <div style={{ padding: 10, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, color: '#b91c1c', fontSize: '0.8125rem', marginBottom: 14 }}>
                    {error}
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Gedung <span className="required">*</span></label>
                  <select
                    className="form-select"
                    value={formData.building_id}
                    onChange={(e) => {
                      const nextBuildingId = e.target.value;
                      const nextFloors = getFloorsForBuilding(nextBuildingId);
                      const keepCurrent = nextFloors.some((f) => f.name === formData.floor);
                      setFormData((p) => ({
                        ...p,
                        building_id: nextBuildingId,
                        floor: keepCurrent ? p.floor : (nextFloors[0]?.name || ''),
                      }));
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
                  <label className="form-label">Nama Area / Ruangan <span className="required">*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Contoh: Lantai 15 - Executive Boardroom"
                    value={formData.name}
                    onChange={(e) => setFormData(p => ({ ...p, name: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Tingkat Lantai <span className="required">*</span></label>
                  {(() => {
                    const buildingFloors = getFloorsForBuilding(formData.building_id);
                    const hasCurrentInList =
                      !formData.floor || buildingFloors.some((f) => f.name === formData.floor);
                    return (
                      <select
                        className="form-select"
                        value={formData.floor}
                        onChange={(e) => setFormData((p) => ({ ...p, floor: e.target.value }))}
                        required
                      >
                        <option value="">
                          {!formData.building_id
                            ? '-- Pilih Gedung Terlebih Dahulu --'
                            : buildingFloors.length === 0
                            ? '-- Belum ada lantai di Master Lantai --'
                            : '-- Pilih Tingkat Lantai --'}
                        </option>
                        {!hasCurrentInList && formData.floor && (
                          <option value={formData.floor}>{formData.floor}</option>
                        )}
                        {buildingFloors.map((fl) => (
                          <option key={fl.id} value={fl.name}>{fl.name}</option>
                        ))}
                      </select>
                    );
                  })()}
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>
                    Daftar lantai diambil dari{' '}
                    <Link to="/admin/floors" onClick={() => setIsModalOpen(false)} style={{ color: '#047857', fontWeight: 600, textDecoration: 'underline' }}>
                      Master Lantai Gedung
                    </Link>
                    .
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Deskripsi / Peruntukan</label>
                  <textarea
                    className="form-textarea"
                    rows={2}
                    placeholder="Keterangan fungsi ruangan atau pintu akses..."
                    value={formData.description}
                    onChange={(e) => setFormData(p => ({ ...p, description: e.target.value }))}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
                  <input
                    type="checkbox"
                    id="area-active-check"
                    checked={formData.active}
                    onChange={(e) => setFormData(p => ({ ...p, active: e.target.checked }))}
                    style={{ width: 16, height: 16, accentColor: '#2563eb' }}
                  />
                  <label htmlFor="area-active-check" style={{ fontSize: '0.875rem', cursor: 'pointer' }}>
                    Status Aktif (Ditampilkan pada formulir patroli & tamu)
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setIsModalOpen(false)} className="btn btn-secondary">
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan Data Area'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation */}
      <ConfirmationDialog
        isOpen={isBulkDeleteOpen}
        onClose={() => !deleting && setIsBulkDeleteOpen(false)}
        onConfirm={handleBulkDelete}
        title="Hapus Data Area / Ruangan?"
        message={`Apakah Anda yakin ingin menghapus ${selectedAreaIds.length} data area atau ruangan yang dipilih? Data yang dihapus tidak dapat digunakan kembali.`}
        confirmType="danger"
        confirmText="Ya, Hapus"
        isLoading={deleting}
      />
    </div>
  );
};

export default MasterAreasPage;
