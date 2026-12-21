import React from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge';
import {
  BarChart2,
  Building,
  CheckCircle,
  CreditCard,
  ExternalLink,
  Info,
  LogOut,
  Search,
  ShieldCheck,
  Users,
  X,
  ArrowRight
} from 'lucide-react';

const filterDrilldownItems = (modal) => {
  const query = (modal.searchQuery || '').toLowerCase().trim();
  const items = modal.items || [];
  if (!query) return items;

  if (modal.category === 'guest') {
    return items.filter(
      (item) =>
        (item.name && item.name.toLowerCase().includes(query)) ||
        (item.institution && item.institution.toLowerCase().includes(query)) ||
        (item.purpose && item.purpose.toLowerCase().includes(query)) ||
        (item.meeting_with && item.meeting_with.toLowerCase().includes(query)) ||
        (item.destination_division && item.destination_division.toLowerCase().includes(query)) ||
        (item.destination_floor && item.destination_floor.toLowerCase().includes(query)) ||
        (item.card_number && item.card_number.toLowerCase().includes(query)) ||
        (item.work_order_number && item.work_order_number.toLowerCase().includes(query)) ||
        (item.status && item.status.toLowerCase().includes(query))
    );
  }

  if (modal.category === 'security') {
    return items.filter(
      (item) =>
        (item.area?.name && item.area.name.toLowerCase().includes(query)) ||
        (item.area?.floor && item.area.floor.toLowerCase().includes(query)) ||
        (item.security?.name && item.security.name.toLowerCase().includes(query)) ||
        (item.description && item.description.toLowerCase().includes(query)) ||
        (item.notes && item.notes.toLowerCase().includes(query)) ||
        (item.status && item.status.toLowerCase().includes(query))
    );
  }

  if (modal.category === 'area_checked' || modal.category === 'area_unchecked') {
    return items.filter(
      (item) =>
        (item.name && item.name.toLowerCase().includes(query)) ||
        (item.floor && item.floor.toLowerCase().includes(query)) ||
        (item.description && item.description.toLowerCase().includes(query)) ||
        (item.security_name && item.security_name.toLowerCase().includes(query)) ||
        (item.latest_status && item.latest_status.toLowerCase().includes(query))
    );
  }

  if (modal.category === 'sessions') {
    return items.filter(
      (item) =>
        (item.building_name && item.building_name.toLowerCase().includes(query)) ||
        (item.floor && item.floor.toLowerCase().includes(query)) ||
        (item.officer_name && item.officer_name.toLowerCase().includes(query)) ||
        (item.shift && item.shift.toLowerCase().includes(query))
    );
  }

  return items;
};

const DashboardDrilldownModal = ({
  modal,
  onClose,
  onSearchChange,
  onOpenPhoto,
  onVerifyGuest,
  onCheckoutGuest,
  actionLoading = false,
}) => {
  if (!modal?.isOpen) return null;

  const filteredItems = filterDrilldownItems(modal);
  const hasGuestActions = Boolean(onVerifyGuest || onCheckoutGuest);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 1040,
          width: '95%',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
        <div className="modal-header" style={{ background: '#f8fafc', padding: '18px 24px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: '#047857',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <BarChart2 size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.1875rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  {modal.title}
                </h2>
                {!modal.loading && (
                  <span style={{
                    background: '#059669',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '2px 9px',
                    borderRadius: 12,
                  }}>
                    {(modal.items || []).length} Data
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.8125rem', color: '#64748b', margin: '4px 0 0 0' }}>
                {modal.subtitle}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {modal.linkTo && (
              <Link
                to={modal.linkTo}
                onClick={onClose}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem' }}
              >
                <span>Buka Halaman</span>
                <ExternalLink size={14} />
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ padding: '6px 10px', borderRadius: 8 }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
          {modal.loading ? (
            <div style={{ padding: '56px 20px', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontSize: '1.0625rem', fontWeight: 600, marginBottom: 6, color: '#0f172a' }}>
                Memuat Rincian Data...
              </div>
              <p style={{ fontSize: '0.875rem', margin: 0 }}>Sedang mengambil data terbaru dari server.</p>
            </div>
          ) : (
            <>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                marginBottom: 16,
                background: '#f8fafc',
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid #e2e8f0',
              }}>
                <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0 }}>
                  <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Ketik kata kunci untuk mencari dalam tabel ini..."
                    value={modal.searchQuery || ''}
                    onChange={(e) => onSearchChange(e.target.value)}
                    style={{ paddingLeft: 38, background: '#ffffff', fontSize: '0.875rem' }}
                  />
                </div>
                <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                  Menampilkan <strong>{filteredItems.length}</strong> dari <strong>{(modal.items || []).length}</strong> entri
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div style={{
                  padding: '44px 16px',
                  textAlign: 'center',
                  background: '#f8fafc',
                  borderRadius: 12,
                  border: '1px dashed #cbd5e1',
                  color: '#64748b',
                }}>
                  <Info size={30} style={{ color: '#94a3b8', margin: '0 auto 8px' }} />
                  <div style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', marginBottom: 4 }}>
                    Tidak Ada Data
                  </div>
                  <p style={{ fontSize: '0.8125rem', margin: 0 }}>
                    {modal.searchQuery
                      ? 'Tidak ditemukan data yang cocok dengan kata kunci pencarian.'
                      : 'Belum ada data tercatat untuk kategori atau periode ini.'}
                  </p>
                </div>
              ) : (
                <div className="table-container" style={{ maxHeight: '52vh', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 10 }}>
                  <table className="custom-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    {modal.category === 'guest' && (
                      <>
                        <thead>
                          <tr>
                            <th style={{ width: 55 }}>Foto</th>
                            <th>Nama & Kategori</th>
                            <th>Instansi / Kampus</th>
                            <th>Tujuan & Lantai</th>
                            <th>No. Kartu</th>
                            <th>Waktu Datang</th>
                            <th>Status</th>
                            {hasGuestActions && <th style={{ textAlign: 'right' }}>Aksi</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.map((g) => (
                            <tr key={g.id}>
                              <td>
                                {g.guest_photo_url || g.identity_photo_url ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenPhoto?.(g.guest_photo_url || g.identity_photo_url, `Foto Tamu: ${g.name}`)}
                                    style={{
                                      width: 38,
                                      height: 38,
                                      borderRadius: 8,
                                      overflow: 'hidden',
                                      border: '1px solid #e2e8f0',
                                      padding: 0,
                                      cursor: 'pointer',
                                      display: 'block',
                                    }}
                                    title="Klik untuk memperbesar foto tamu"
                                  >
                                    <img src={g.guest_photo_url || g.identity_photo_url} alt={g.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  </button>
                                ) : (
                                  <div style={{ width: 38, height: 38, borderRadius: 8, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                                    <Users size={18} />
                                  </div>
                                )}
                              </td>
                              <td>
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{g.name}</div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                                  <span style={{
                                    fontSize: '0.6875rem',
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    background: g.category === 'magang' ? '#f8fafc' : (g.category === 'vendor' ? '#fefce8' : '#f0fdf4'),
                                    color: g.category === 'magang' ? '#475569' : (g.category === 'vendor' ? '#92400e' : '#047857'),
                                    border: `1px solid ${g.category === 'magang' ? '#cbd5e1' : (g.category === 'vendor' ? '#fde68a' : '#bbf7d0')}`,
                                  }}>
                                    {g.category === 'magang' ? 'Magang / PKL' : (g.category === 'vendor' ? 'Vendor' : 'Tamu Umum')}
                                  </span>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{g.identity_type}</span>
                                </div>
                              </td>
                              <td>
                                <div style={{ fontWeight: 500, color: '#1e293b' }}>{g.institution}</div>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Keperluan: {g.purpose}</div>
                                {g.work_order_number && (
                                  <div style={{ fontSize: '0.6875rem', color: '#92400e', fontWeight: 600, fontFamily: 'monospace', marginTop: 2 }}>
                                    No. Surat: {g.work_order_number}
                                  </div>
                                )}
                              </td>
                              <td>
                                <div style={{ fontWeight: 500, color: '#1e293b' }}>{g.destination_division}</div>
                                <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>
                                  {g.destination_floor && g.destination_floor !== '-' ? g.destination_floor : 'Belum Ditentukan'}
                                </div>
                              </td>
                              <td>
                                {g.card_number ? (
                                  <span style={{
                                    fontFamily: 'monospace',
                                    fontWeight: 700,
                                    fontSize: '0.8125rem',
                                    background: '#eff6ff',
                                    color: '#1d4ed8',
                                    padding: '3px 8px',
                                    borderRadius: 6,
                                    border: '1px solid #bfdbfe',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                  }}>
                                    <CreditCard size={12} />
                                    <span>{g.card_number}</span>
                                  </span>
                                ) : (
                                  <span style={{ color: '#94a3b8', fontSize: '0.8125rem' }}>-</span>
                                )}
                              </td>
                              <td style={{ fontSize: '0.8125rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                                <div>{new Date(g.submitted_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{new Date(g.submitted_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</div>
                              </td>
                              <td>
                                <StatusBadge status={g.status} />
                              </td>
                              {hasGuestActions && (
                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                  {g.status === 'Menunggu Verifikasi' && onVerifyGuest ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        onVerifyGuest(g);
                                      }}
                                      className="btn btn-primary btn-sm"
                                      style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                                    >
                                      <CheckCircle size={12} />
                                      <span>Verifikasi</span>
                                    </button>
                                  ) : g.status === 'Sedang Berkunjung' && onCheckoutGuest ? (
                                    <button
                                      type="button"
                                      disabled={actionLoading}
                                      onClick={() => {
                                        onClose();
                                        onCheckoutGuest(g);
                                      }}
                                      className="btn btn-secondary btn-sm"
                                      style={{ padding: '4px 10px', fontSize: '0.72rem', color: '#b45309' }}
                                    >
                                      <LogOut size={12} />
                                      <span>Check-Out</span>
                                    </button>
                                  ) : (
                                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>-</span>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </>
                    )}

                    {modal.category === 'security' && (
                      <>
                        <thead>
                          <tr>
                            <th style={{ width: 55 }}>Foto</th>
                            <th>Area & Lantai</th>
                            <th>Petugas Security</th>
                            <th>Waktu Patroli</th>
                            <th>Status Kondisi</th>
                            <th>Deskripsi / Temuan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.map((l) => (
                            <tr key={l.id}>
                              <td>
                                {l.photo_url ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenPhoto?.(l.photo_url, `Inspeksi Area: ${l.area?.name} (${l.status})`)}
                                    style={{ width: 38, height: 38, borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0', padding: 0, cursor: 'pointer', display: 'block' }}
                                  >
                                    <img src={l.photo_url} alt={l.area?.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  </button>
                                ) : (
                                  <div style={{ width: 38, height: 38, borderRadius: 8, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                                    <Building size={18} />
                                  </div>
                                )}
                              </td>
                              <td>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>{l.area?.name}</div>
                                <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>{l.area?.floor}</div>
                              </td>
                              <td style={{ fontWeight: 600, color: '#1e293b' }}>{l.security?.name || '-'}</td>
                              <td style={{ fontSize: '0.8125rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                                <div>{new Date(l.checked_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{new Date(l.checked_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</div>
                              </td>
                              <td><StatusBadge status={l.status} /></td>
                              <td style={{ fontSize: '0.8125rem', color: '#1e293b' }}>{l.description}</td>
                            </tr>
                          ))}
                        </tbody>
                      </>
                    )}

                    {modal.category === 'area_checked' && (
                      <>
                        <thead>
                          <tr>
                            <th style={{ width: 55 }}>Foto</th>
                            <th>Nama Area Gedung</th>
                            <th>Lantai</th>
                            <th>Status Pengecekan</th>
                            <th>Petugas Pemeriksa</th>
                            <th>Waktu Pengecekan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.map((a) => (
                            <tr key={a.id}>
                              <td>
                                {a.photo_url ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenPhoto?.(a.photo_url, `Inspeksi Area: ${a.name} (${a.latest_status})`)}
                                    style={{ width: 38, height: 38, borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0', padding: 0, cursor: 'pointer', display: 'block' }}
                                  >
                                    <img src={a.photo_url} alt={a.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  </button>
                                ) : (
                                  <div style={{ width: 38, height: 38, borderRadius: 8, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                                    <Building size={18} />
                                  </div>
                                )}
                              </td>
                              <td>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>{a.name}</div>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{a.description}</div>
                              </td>
                              <td style={{ fontWeight: 600, color: '#059669', fontSize: '0.8125rem' }}>{a.floor}</td>
                              <td><StatusBadge status={a.latest_status} /></td>
                              <td style={{ fontWeight: 600, color: '#1e293b' }}>{a.security_name}</td>
                              <td style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                                {a.checked_at ? `${new Date(a.checked_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB` : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </>
                    )}

                    {modal.category === 'area_unchecked' && (
                      <>
                        <thead>
                          <tr>
                            <th style={{ width: 50 }}>No</th>
                            <th>Nama Area Gedung</th>
                            <th>Lantai</th>
                            <th>Deskripsi Area</th>
                            <th>Status Shift</th>
                            <th>Tindakan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.map((a, idx) => (
                            <tr key={a.id}>
                              <td style={{ fontWeight: 700, color: '#94a3b8' }}>{idx + 1}</td>
                              <td style={{ fontWeight: 700, color: '#0f172a' }}>{a.name}</td>
                              <td style={{ fontWeight: 600, color: '#059669', fontSize: '0.8125rem' }}>{a.floor}</td>
                              <td style={{ fontSize: '0.8125rem', color: '#64748b' }}>{a.description || '-'}</td>
                              <td>
                                <span style={{
                                  background: '#fffbeb',
                                  color: '#b45309',
                                  border: '1px solid #fde68a',
                                  fontWeight: 700,
                                  fontSize: '0.75rem',
                                  padding: '3px 8px',
                                  borderRadius: 6,
                                }}>
                                  Belum Diperiksa
                                </span>
                              </td>
                              <td>
                                <Link
                                  to="/security-book"
                                  onClick={onClose}
                                  className="btn btn-secondary btn-sm"
                                  style={{ fontSize: '0.75rem', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <span>Buka Security Book</span>
                                  <ArrowRight size={12} />
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </>
                    )}

                    {modal.category === 'sessions' && (
                      <>
                        <thead>
                          <tr>
                            <th>ID Sesi</th>
                            <th>Gedung & Lantai</th>
                            <th>Petugas Jaga</th>
                            <th>Mulai Patroli</th>
                            <th>Progres Lokasi</th>
                            <th style={{ textAlign: 'right' }}>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.map((s) => (
                            <tr key={s.id}>
                              <td style={{ fontWeight: 700, color: '#475569' }}>#{s.id}</td>
                              <td>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>{s.building_name}</div>
                                <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>{s.floor}</div>
                              </td>
                              <td>
                                <div style={{ fontWeight: 600, color: '#1e293b' }}>{s.officer_name}</div>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{s.shift}</div>
                              </td>
                              <td style={{ fontSize: '0.8125rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                                {s.started_at ? new Date(s.started_at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB' : '-'}
                              </td>
                              <td>
                                <span style={{ fontWeight: 700, color: '#047857' }}>
                                  {s.checked_items || 0} / {s.total_items || 0} Lokasi
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <Link
                                  to="/security-book"
                                  onClick={onClose}
                                  className="btn btn-primary btn-sm"
                                  style={{ fontSize: '0.75rem', padding: '5px 10px' }}
                                >
                                  <ShieldCheck size={13} />
                                  <span>Lanjutkan</span>
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </>
                    )}
                  </table>
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', background: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
          <span style={{ fontSize: '0.8125rem', color: '#64748b' }}>
            Klik foto untuk memperbesar dokumentasi.
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Tutup
            </button>
            {modal.linkTo && (
              <Link
                to={modal.linkTo}
                onClick={onClose}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <span>Buka Halaman Lengkap</span>
                <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardDrilldownModal;
