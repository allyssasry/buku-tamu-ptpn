import React, { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { notifyLiveDataChange } from '../hooks/useAutoRefresh';
import { removeFastCache } from '../utils/fastCache';
import ConfirmationDialog from '../components/ConfirmationDialog';
import {
  UserCheck,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Search,
  AlertCircle,
  X,
  Phone,
  BadgeCheck,
} from 'lucide-react';

const MasterSecurityOfficersPage = () => {
  const { isAdmin } = useAuth();
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedOfficerIds, setSelectedOfficerIds] = useState([]);
  const selectAllCheckboxRef = useRef(null);

  // Add / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOfficer, setEditingOfficer] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    badge_number: '',
    position: 'Anggota Security',
    phone: '',
    notes: '',
    active: true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Bulk Delete State
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState(null);

  const fetchOfficers = async () => {
    try {
      setLoading(true);
      const params = {
        search: search || undefined,
        _ts: Date.now(),
      };
      const res = await api.get('/security-officers', { params });
      setOfficers(Array.isArray(res.data) ? res.data : []);
      setSelectedOfficerIds([]);
    } catch (err) {
      console.error('Gagal mengambil master petugas security:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOfficers();
  }, [search]);

  const syncChecklistDropdown = () => {
    removeFastCache('security_book_template');
    notifyLiveDataChange('security-officers');
  };

  const handleOpenAdd = () => {
    setEditingOfficer(null);
    setFormData({
      name: '',
      badge_number: '',
      position: 'Anggota Security',
      phone: '',
      notes: '',
      active: true,
    });
    setError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (officer) => {
    setEditingOfficer(officer);
    setFormData({
      name: officer.name || '',
      badge_number: officer.badge_number || '',
      position: officer.position || 'Anggota Security',
      phone: officer.phone || '',
      notes: officer.notes || '',
      active: officer.active !== false,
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
        name: formData.name.trim(),
        badge_number: formData.badge_number.trim() || null,
        position: formData.position.trim() || null,
        phone: formData.phone.trim() || null,
        notes: formData.notes.trim() || null,
        active: Boolean(formData.active),
      };
      if (editingOfficer) {
        await api.put(`/security-officers/${editingOfficer.id}`, payload);
      } else {
        await api.post('/security-officers', payload);
      }
      setIsModalOpen(false);
      await fetchOfficers();
      syncChecklistDropdown();
      setFeedbackNotice({
        type: 'success',
        text: editingOfficer
          ? 'Data petugas security berhasil diperbarui.'
          : 'Petugas security baru berhasil ditambahkan dan otomatis muncul di dropdown Security Book.',
        blockedOfficers: [],
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan data petugas security.');
    } finally {
      setSaving(false);
    }
  };

  const visibleOfficerIds = officers.map((o) => o.id);
  const selectedVisibleCount = visibleOfficerIds.filter((id) => selectedOfficerIds.includes(id)).length;
  const isAllVisibleSelected = visibleOfficerIds.length > 0 && selectedVisibleCount === visibleOfficerIds.length;
  const isSomeVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleOfficerIds.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isSomeVisibleSelected;
    }
  }, [isSomeVisibleSelected]);

  const handleToggleSelectAll = () => {
    if (!isAdmin || visibleOfficerIds.length === 0) return;
    if (isAllVisibleSelected) {
      setSelectedOfficerIds([]);
    } else {
      setSelectedOfficerIds(visibleOfficerIds);
    }
  };

  const handleToggleSelectRow = (officerId) => {
    if (!isAdmin) return;
    setSelectedOfficerIds((prev) =>
      prev.includes(officerId) ? prev.filter((id) => id !== officerId) : [...prev, officerId]
    );
  };

  const handleBulkDelete = async () => {
    if (!isAdmin || selectedOfficerIds.length === 0) return;
    setDeleting(true);
    try {
      const res = await api.post('/security-officers/bulk-delete', { ids: selectedOfficerIds }, { timeout: 60000 });
      const blocked = res.data?.blocked_officers || [];

      setIsBulkDeleteOpen(false);
      setSelectedOfficerIds([]);
      await fetchOfficers();
      syncChecklistDropdown();

      setFeedbackNotice({
        type: blocked.length > 0 ? 'warning' : 'success',
        text: res.data?.message || 'Data petugas security terpilih berhasil dihapus.',
        blockedOfficers: blocked,
      });
    } catch (err) {
      const data = typeof err.response?.data === 'object' && err.response?.data !== null ? err.response.data : {};
      const blocked = data.blocked_officers || [];

      setIsBulkDeleteOpen(false);
      setSelectedOfficerIds([]);
      setFeedbackNotice({
        type: blocked.length > 0 ? 'warning' : 'error',
        text: data.message || `Gagal menghapus data petugas${err.response ? ` (HTTP ${err.response.status})` : ''}.`,
        blockedOfficers: blocked,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeactivateBlockedOfficers = async () => {
    const activeBlockedIds = (feedbackNotice?.blockedOfficers || [])
      .filter((o) => o.active)
      .map((o) => o.id);

    if (!isAdmin || activeBlockedIds.length === 0) return;
    setDeactivating(true);
    try {
      const res = await api.post('/security-officers/bulk-deactivate', { ids: activeBlockedIds }, { timeout: 60000 });
      await fetchOfficers();
      syncChecklistDropdown();
      setFeedbackNotice({
        type: 'success',
        text: res.data?.message || 'Petugas security terkait riwayat berhasil dinonaktifkan.',
        blockedOfficers: [],
      });
    } catch (err) {
      const data = typeof err.response?.data === 'object' && err.response?.data !== null ? err.response.data : {};
      setFeedbackNotice({
        type: 'error',
        text: data.message || 'Gagal menonaktifkan data petugas security.',
        blockedOfficers: [],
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
        marginBottom: 24,
      }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.625rem', fontWeight: 700, color: '#0f172a' }}>
            Master Petugas Security
          </h1>
          <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
            Kelola daftar nama petugas jaga yang tampil pada dropdown Tambah Pengecekan Area di Security Book
          </p>
        </div>

        <button onClick={handleOpenAdd} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Plus size={16} />
          <span>Tambah Petugas Security</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="glass-card" style={{ padding: '14px 20px', marginBottom: 20 }}>
        <div style={{ position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: 38 }}
            placeholder="Cari nama petugas, jabatan/regu, ID/NRP, atau no. HP..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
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
              {feedbackNotice.blockedOfficers?.some((o) => o.active) && (
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8125rem' }}>
                    Petugas yang sudah memiliki riwayat patroli tidak dapat dihapus permanen. Anda dapat menonaktifkannya agar tidak lagi muncul di dropdown:
                  </span>
                  <button
                    type="button"
                    onClick={handleDeactivateBlockedOfficers}
                    disabled={deactivating}
                    className="btn btn-secondary btn-sm"
                    style={{ borderColor: '#f59e0b', color: '#92400e', background: '#ffffff' }}
                  >
                    {deactivating ? 'Menonaktifkan...' : 'Nonaktifkan Petugas Terpakai'}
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
            background: selectedOfficerIds.length > 0 ? '#fef2f2' : '#ffffff',
            border: `1px solid ${selectedOfficerIds.length > 0 ? '#fecaca' : '#e2e8f0'}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.8125rem',
                fontWeight: 600,
                padding: '3px 10px',
                borderRadius: 6,
                background: selectedOfficerIds.length > 0 ? '#fee2e2' : '#f1f5f9',
                color: selectedOfficerIds.length > 0 ? '#b91c1c' : '#475569',
              }}
            >
              {selectedOfficerIds.length} Data Dipilih
            </span>
            {selectedOfficerIds.length > 0 ? (
              <button
                type="button"
                onClick={() => setSelectedOfficerIds([])}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem' }}
              >
                Batalkan Pilihan
              </button>
            ) : (
              <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                Centang data petugas security pada tabel untuk menghapus sekaligus.
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsBulkDeleteOpen(true)}
            disabled={selectedOfficerIds.length === 0 || deleting}
            className="btn btn-danger btn-sm"
            style={{
              opacity: selectedOfficerIds.length === 0 || deleting ? 0.5 : 1,
              cursor: selectedOfficerIds.length === 0 || deleting ? 'not-allowed' : 'pointer',
            }}
          >
            <Trash2 size={14} />
            <span>
              Hapus Terpilih
              {selectedOfficerIds.length > 0 ? ` (${selectedOfficerIds.length})` : ''}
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
                    disabled={loading || officers.length === 0}
                    aria-label="Pilih Semua"
                    title="Pilih Semua data pada halaman ini"
                    style={{ width: 16, height: 16, cursor: officers.length > 0 ? 'pointer' : 'not-allowed', accentColor: '#dc2626' }}
                  />
                </th>
              )}
              <th style={{ width: 50 }}>No</th>
              <th>Nama Petugas Security</th>
              <th>Jabatan / Regu</th>
              <th>No. Anggota / NRP</th>
              <th>Kontak</th>
              <th>Riwayat Patroli</th>
              <th>Status Aktif</th>
              <th style={{ textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 9 : 8} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Memuat master petugas security...
                </td>
              </tr>
            ) : officers.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 9 : 8} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  Belum ada data petugas security yang terdaftar.
                </td>
              </tr>
            ) : (
              officers.map((officer, idx) => {
                const isSelected = selectedOfficerIds.includes(officer.id);
                return (
                  <tr key={officer.id} style={{ background: isSelected ? '#fef2f2' : undefined }}>
                    {isAdmin && (
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectRow(officer.id)}
                          aria-label={`Pilih ${officer.name}`}
                          style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#dc2626' }}
                        />
                      </td>
                    )}
                    <td style={{ fontWeight: 600, color: '#94a3b8' }}>{idx + 1}</td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#0f172a' }}>
                        <UserCheck size={14} style={{ color: '#047857' }} />
                        <span>{officer.name}</span>
                      </div>
                      {officer.notes && (
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                          {officer.notes}
                        </div>
                      )}
                    </td>
                    <td>
                      {officer.position ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontWeight: 600,
                          fontSize: '0.8125rem',
                          color: '#047857',
                          background: '#ecfdf5',
                          padding: '2px 8px',
                          borderRadius: 4,
                        }}>
                          {officer.position}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.8125rem' }}>-</span>
                      )}
                    </td>
                    <td style={{ fontSize: '0.8125rem', color: '#334155', fontFamily: officer.badge_number ? 'monospace' : undefined }}>
                      {officer.badge_number ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <BadgeCheck size={13} style={{ color: '#0284c7' }} />
                          <span>{officer.badge_number}</span>
                        </span>
                      ) : '-'}
                    </td>
                    <td style={{ fontSize: '0.8125rem', color: '#475569' }}>
                      {officer.phone ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Phone size={12} style={{ color: '#64748b' }} />
                          <span>{officer.phone}</span>
                        </span>
                      ) : '-'}
                    </td>
                    <td>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#334155' }}>
                        {officer.sessions_count ?? 0} Sesi
                      </span>
                    </td>
                    <td>
                      {officer.active ? (
                        <span className="badge badge-aman">Aktif</span>
                      ) : (
                        <span className="badge badge-selesai">Non-aktif</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        onClick={() => handleOpenEdit(officer)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '5px 8px' }}
                        title="Edit Petugas Security"
                      >
                        <Edit2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Security Officer Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                {editingOfficer ? 'Edit Petugas Security' : 'Tambah Petugas Security Baru'}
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
                  <label className="form-label">Nama Petugas Security <span className="required">*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Contoh: Budi Santoso"
                    value={formData.name}
                    onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Jabatan / Regu</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Contoh: Danru / Anggota Regu A"
                      value={formData.position}
                      onChange={(e) => setFormData((p) => ({ ...p, position: e.target.value }))}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">No. Anggota / NRP</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Contoh: SEC-001 (opsional)"
                      value={formData.badge_number}
                      onChange={(e) => setFormData((p) => ({ ...p, badge_number: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">No. HP / WhatsApp</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="08xxxxxxxxxx (opsional)"
                    value={formData.phone}
                    onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Catatan / Pos Tugas</label>
                  <textarea
                    className="form-textarea"
                    rows={2}
                    placeholder="Keterangan tugas atau pos jaga (opsional)..."
                    value={formData.notes}
                    onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
                  <input
                    type="checkbox"
                    id="officer-active-check"
                    checked={formData.active}
                    onChange={(e) => setFormData((p) => ({ ...p, active: e.target.checked }))}
                    style={{ width: 16, height: 16, accentColor: '#047857' }}
                  />
                  <label htmlFor="officer-active-check" style={{ fontSize: '0.875rem', cursor: 'pointer' }}>
                    Status Aktif (Ditampilkan pada dropdown Petugas Jaga di Security Book)
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setIsModalOpen(false)} className="btn btn-secondary">
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan Data Petugas'}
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
        title="Hapus Data Petugas Security?"
        message={`Apakah Anda yakin ingin menghapus ${selectedOfficerIds.length} data petugas security yang dipilih? Petugas yang masih memiliki riwayat pemeriksaan Security Book akan dilindungi dari penghapusan permanen.`}
        confirmType="danger"
        confirmText="Ya, Hapus"
        isLoading={deleting}
      />
    </div>
  );
};

export default MasterSecurityOfficersPage;
