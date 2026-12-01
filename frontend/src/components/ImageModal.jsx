import React, { useEffect, useState } from 'react';
import { X, ExternalLink, Download, FileText } from 'lucide-react';
import { dataUriToBlobInfo } from '../utils/documentHelper';

const ImageModal = ({
  isOpen,
  onClose,
  src,
  title = 'Dokumentasi Foto',
  isPdf: isPdfProp,
  externalUrl,
  downloadName,
}) => {
  const [resolvedSrc, setResolvedSrc] = useState('');
  const [detectedPdf, setDetectedPdf] = useState(false);

  useEffect(() => {
    if (!isOpen || !src) {
      setResolvedSrc('');
      setDetectedPdf(false);
      return;
    }

    let createdBlobUrl = null;

    if (typeof src === 'string' && src.startsWith('data:')) {
      const info = dataUriToBlobInfo(src);
      if (info?.blobUrl) {
        createdBlobUrl = info.blobUrl;
        setResolvedSrc(info.blobUrl);
        setDetectedPdf(typeof isPdfProp === 'boolean' ? isPdfProp : info.isPdf);
      } else {
        setResolvedSrc(src);
        setDetectedPdf(
          typeof isPdfProp === 'boolean'
            ? isPdfProp
            : src.startsWith('data:application/pdf')
        );
      }
    } else {
      setResolvedSrc(src);
      setDetectedPdf(
        typeof isPdfProp === 'boolean'
          ? isPdfProp
          : typeof src === 'string' && src.toLowerCase().includes('.pdf')
      );
    }

    return () => {
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [isOpen, src, isPdfProp]);

  if (!isOpen || !src) return null;

  const activeSrc = resolvedSrc || src;
  const openTabHref = externalUrl || activeSrc;
  const effectiveDownloadName =
    downloadName ||
    (detectedPdf ? 'surat_perintah_kerja.pdf' : 'dokumentasi_tamu.jpg');

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: detectedPdf ? 920 : 840,
          width: '94vw',
          background: '#ffffff',
          border: '1px solid #cbd5e1',
        }}
      >
        <div className="modal-header" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div
            style={{
              fontWeight: 600,
              color: 'var(--text-primary)',
              fontSize: '1rem',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {detectedPdf && <FileText size={18} style={{ color: '#dc2626' }} />}
            <span>{title}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <a
              href={activeSrc}
              download={effectiveDownloadName}
              className="btn btn-secondary btn-sm"
              title="Unduh Dokumen / Gambar"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <Download size={14} />
              <span style={{ fontSize: '0.75rem' }}>Unduh</span>
            </a>

            <a
              href={openTabHref}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
              title="Buka di Tab Baru"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <ExternalLink size={14} />
              <span style={{ fontSize: '0.75rem' }}>Tab Baru</span>
            </a>

            <button
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ padding: '6px' }}
              title="Tutup"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {detectedPdf ? (
          <div
            style={{
              padding: 12,
              background: '#f1f5f9',
              borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <iframe
              src={activeSrc}
              title={title}
              style={{
                width: '100%',
                height: '72vh',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                background: '#ffffff',
              }}
            />
            <div
              style={{
                fontSize: '0.75rem',
                color: '#475569',
                textAlign: 'center',
              }}
            >
              Jika pratinjau PDF tidak tampil pada browser HP, silakan tekan tombol{' '}
              <strong>Tab Baru</strong> atau <strong>Unduh</strong> di kanan atas.
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: 16,
              display: 'flex',
              justifyContent: 'center',
              background: '#f8fafc',
              borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
            }}
          >
            <img
              src={activeSrc}
              alt={title}
              style={{
                maxWidth: '100%',
                maxHeight: '75vh',
                objectFit: 'contain',
                borderRadius: 8,
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default ImageModal;
