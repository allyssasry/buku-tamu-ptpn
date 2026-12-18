import React, { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConfirmationDialog from '../components/ConfirmationDialog';
import { Layers, Building2, Plus, Edit2, Trash2, CheckCircle2, Search, AlertCircle, X } from 'lucide-react';

const MasterFloorsPage = () => {
  const { isAdmin } = useAuth();
  const [floors, setFloors] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [selectedFloorIds, setSelectedFloorIds] = useState([]);
  const selectAllCheckboxRef = useRef(null);

  // Add / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFloor, setEditingFloor] = useState(null);
  const [formData, setFormData] = useState({
    building_id: '',
    name: '',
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

  const fetchBuildings = async () => {
    try {
      const res = await api.get('/buildings', { params: { active_only: true } });
      setBuildings(res.data || []);
    } catch (err) {
      console.error('Gagal mengambil daftar gedung:', err);
    }
  };

  const fetchFloors = async () => {
    try {
      setLoading(true);
      const params = {
        search: search || undefined,
        building_id: buildingFilter !== 'all' ? buildingFilter : undefined,
      };
      const res = await api.get('/floors', { params });
      setFloors(res.data || []);
      setSelectedFloorIds([]);
    } catch (err) {
      console.error('Gagal mengambil data lantai:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBuildings();
  }, []);

  useEffect(() => {
    fetchFloors();
  }, [search, buildingFilter]);

  const handleOpenAdd = () => {
    const defaultBuilding =
      buildings.find((b) => b.name?.toLowerCase().includes('agro plaza'))?.id ||
      buildings[0]?.id ||
      '';
    setEditingFloor(null);
    setFormData({
      building_id: buildingFilter !== 'all' ? buildingFilter : String(defaultBuilding),
      name: '',
      description: '',
      active: true,
    });
    setError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (fl) => {
    setEditingFloor(fl);
    setFormData({
      building_id: String(fl.building_id || fl.building?.id || buildings[0]?.id || ''),
      name: fl.name,
      description: fl.description || '',
      active: fl.active,
    });
    setError('');
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...formData,
        building_id: Number(formData.building_id),
      };
      if (editingFloor) {
        await api.put(`/floors/${editingFloor.id}`, payload);
      } else {
        await api.post('/floors', payload);
      }
      setIsModalOpen(false);
      await fetchFloors();
      setFeedbackNotice({
        type: 'success',
        text: editingFloor ? 'Data lantai berhasil diperbarui.' : 'Data lantai baru berhasil ditambahkan.',
        blockedFloors: [],
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan data lantai.');
    } finally {
      setSaving(false);
    }
  };

  const visibleFloorIds = floors.map((f) => f.id);
  const selectedVisibleCount = visibleFloorIds.filter((id) => selectedFloorIds.includes(id)).length;
  const isAllVisibleSelected = visibleFloorIds.length > 0 && selectedVisibleCount === visibleFloorIds.length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleFloorIds.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isSomeVisibleSelected;
    }
  }, [isSomeVisibleSelected]);

  const handleToggleSelectAll = () => {
    if (!isAdmin || visibleFloorIds.length === 0) return;
    if (isAllVisibleSelected) {
      setSelectedFloorIds([]);
    } else {
      setSelectedFloorIds(visibleFloorIds);
    }
  };

  const handleToggleSelectRow = (floorId) => {
    if (!isAdmin) return;
    setSelectedFloorIds((prev) =>
      prev.includes(floorId) ? prev.filter((id) => id !== floorId) : [...prev, floorId]
    );
  };

  const handleBulkDelete = async () => {
    if (!isAdmin || selectedFloorIds.length === 0) return;
    setDeleting(true);
    try {
      const res = await api.post('/floors/bulk-delete', { ids: selectedFloorIds }, { timeout: 60000 });
      const blocked = res.data?.blocked_floors || [];

      setIsBulkDeleteOpen(false);
      setSelectedFloorIds([]);
      await fetchFloors();

      setFeedbackNotice({
        type: blocked.length > 0 ? 'warning' : 'success',
        text: res.data?.message || 'Data lantai terpilih berhasil dihapus.',
        blockedFloors: blocked,
      });
    } catch (err) {
      const data = typeof err.response?.data === 'object' && err.response?.data !== null ? err.response.data : {};
      const blocked = data.blocked_floors || [];

      setIsBulkDeleteOpen(false);
      setSelectedFloorIds([]);
      setFeedbackNotice({
        type: blocked.length > 0 ? 'warning' : 'error',
        text: data.message || `Gagal menghapus data lantai${err.response ? ` (HTTP ${err.response.status})` : ''}.`,
        blockedFloors: blocked,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeactivateBlockedFloors = async () => {
    const activeBlockedIds = (feedbackNotice?.blockedFloors || [])
      .filter((f) => f.active)
      .map((f) => f.id);

    if (!isAdmin || activeBlockedIds.length === 0) return;
    setDeactivating(true);
    try {
      const res = await api.post('/floors/bulk-deactivate', { ids: activeBlockedIds }, { timeout: 60000 });
      await fetchFloors();
      setFeedbackNotice({
        type: 'success',
        text: res.data?.message || 'Lantai terpakai berhasil dinonaktifkan.',
        blockedFloors: [],
      });
    } catch (err) {
      const data = typeof err.response?.data === 'object' && err.response?.data !== null ? err.response.data : {};
      setFeedbackNotice({
        type: 'error',
        text: data.message || 'Gagal menonaktifkan lantai terpakai.',
        blockedFloors: [],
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
            Master Data Lantai Gedung
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Kelola daftar tingkat lantai per gedung sebagai pilihan dropdown pada Master Area Gedung
          </p>
        </div>

        <button onClick={handleOpenAdd} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Plus size={16} />
          <span>Tambah Lantai Baru</span>
        </button>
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
              placeholder="Cari nama lantai atau gedung..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ flex: '1 1 180px', minWidth: 0 }}>
            <select
              className="form-select"
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
            >
              <option value="all">Semua Gedung</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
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
            border: `1px solid ${
              feedbackNotice.type === 'success'
                ? '#a7f3d0'
                : feedbackNotice.type === 'warning'
                ? '#fde68a'
                : '#fecaca'
            }`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 220 }}>
            {feedbackNotice.type === 'success' ? (
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <div>
              <div style={{ fontWeight: 600 }}>{feedbackNotice.text}</div>
              {feedbackNotice.blockedFloors?.some((f) => f.active) && (
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8125rem' }}>
                    Lantai yang masih memiliki area terkait tidak dapat dihapus permanen. Anda dapat menonaktifkannya:
                  </span>
                  <button
                    type="button"
                    onClick={handleDeactivateBlockedFloors}
                    disabled={deactivating}
                    className="btn btn-secondary btn-sm"
                    style={{ borderColor: '#f59e0b', color: '#92400e', background: '#ffffff' }}
                  >
                    {deactivating ? 'Menonaktifkan...' : 'Nonaktifkan Lantai Terpakai'}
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
            background: selectedFloorIds.length > 0 ? '#fef2f2' : '#ffffff',
            border: `1px solid ${selectedFloorIds.length > 0 ? '#fecaca' : '#e2e8f0'}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.8125rem',
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 6,
                background: selectedFloorIds.length > 0 ? '#fee2e2' : '#f1f5f9',
                color: selectedFloorIds.length > 0 ? '#b91c1c' : '#475569',
              }}
            >
              {selectedFloorIds.length} Data Dipilih
            </span>
            {selectedFloorIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedFloorIds([])}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem' }}
              >
                Batalkan Pilihan
              </button>
            ) : (
              <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                Centang data lantai pada tabel untuk menghapus sekaligus.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsBulkDeleteOpen(true)}
            disabled={selectedFloorIds.length === 0 || deleting}
            className="btn btn-danger btn-sm"
            style={{
              opacity: selectedFloorIds.length === 0 || deleting ? 0.5 : 1,
              cursor: selectedFloorIds.length === 0 || deleting ? 'not-allowed' : 'pointer',
            }}
          >
            <Trash2 size={14} />
            <span>
              Hapus Terpilih
              {selectedFloorIds.length > 0 ? ` (${selectedFloorIds.length})` : ''}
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
                    disabled={loading || floors.length === 0}
                    aria-label="Pilih Semua"
                    title="Pilih Semua data pada halaman ini"
                    style={{ width: 16, height: 16, cursor: floors.length > 0 ? 'pointer' : 'not-allowed', accentColor: '#dc2626' }}
                  />
                </th>
              )}
              <th style={{ width: 50 }}>No</th>
              <th>Nama Lantai</th>
              <th>Gedung</th>
              <th>Deskripsi</th>
              <th>Total Area</th>
              <th>Status Aktif</th>
              <th style={{ textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Memuat master data lantai...
                </td>
              </tr>
            ) : floors.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Belum ada data lantai yang terdaftar.
                </td>
              </tr>
            ) : (
              floors.map((fl, idx) => {
                const isSelected = selectedFloorIds.includes(fl.id);
                return (
                  <tr key={fl.id} style={{ background: isSelected ? '#fef2f2' : undefined }}>
                    {isAdmin && (
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectRow(fl.id)}
                          aria-label={`Pilih ${fl.name}`}
                          style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#dc2626' }}
                        />
                      </td>
                    )}
                    <td style={{ fontWeight: 600, color: '#94a3b8' }}>{idx + 1}</td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#0369a1' }}>
                        <Layers size={14} />
                        <span>{fl.name}</span>
                      </div>
                    </td>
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
                        <span>{fl.building?.name || '-'}</span>
                      </span>
                    </td>
                    <td style={{ fontSize: '0.8125rem', color: '#475569' }}>{fl.description || '-'}</td>
                    <td>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155' }}>
                        {fl.areas_count ?? 0} Area
                      </span>
                    </td>
                    <td>
                      {fl.active ? (
                        <span className="badge badge-aman">Aktif</span>
                      ) : (
                        <span className="badge badge-selesai">Non-aktif</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          onClick={() => handleOpenEdit(fl)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 8px' }}
                          title="Edit Lantai"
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

      {/* Add / Edit Floor Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                {editingFloor ? 'Edit Master Lantai' : 'Tambah Lantai Gedung Baru'}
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
                  <label className="form-label">Gedung (dari Master Data Gedung) <span className="required">*</span></label>
                  <select
                    className="form-select"
                    value={formData.building_id}
                    onChange={(e) => setFormData((p) => ({ ...p, building_id: e.target.value }))}
                    required
                  >
                    <option value="">-- Pilih Gedung --</option>
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Nama / Tingkat Lantai <span className="required">*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Contoh: Lantai 11, Lantai 15, Lantai G"
                    value={formData.name}
                    onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Deskripsi / Keterangan</label>
                  <textarea
                    className="form-textarea"
                    rows={2}
                    placeholder="Keterangan singkat lantai (opsional)..."
                    value={formData.description}
                    onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
                  <input
                    type="checkbox"
                    id="floor-active-check"
                    checked={formData.active}
                    onChange={(e) => setFormData((p) => ({ ...p, active: e.target.checked }))}
                    style={{ width: 16, height: 16, accentColor: '#047857' }}
                  />
                  <label htmlFor="floor-active-check" style={{ fontSize: '0.875rem', cursor: 'pointer' }}>
                    Status Aktif (Ditampilkan pada pilihan dropdown Master Area)
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setIsModalOpen(false)} className="btn btn-secondary">
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan Data Lantai'}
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
        title="Hapus Data Lantai Gedung?"
        message={`Apakah Anda yakin ingin menghapus ${selectedFloorIds.length} data lantai yang dipilih? Data lantai yang masih memiliki area monitoring terkait akan dilindungi dari penghapusan permanen.`}
        confirmType="danger"
        confirmText="Ya, Hapus"
        isLoading={deleting}
      />
    </div>
  );
};

export default MasterFloorsPage;
