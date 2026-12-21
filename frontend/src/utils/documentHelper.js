import api from '../api/client';

/**
 * Convert a base64 Data URL into a same-origin Blob URL so browsers (Chrome/Edge/Safari)
 * can open PDFs and images in iframes or new tabs without top-frame data: URL blocking.
 */
export const dataUriToBlobInfo = (dataUri) => {
  if (!dataUri || typeof dataUri !== 'string' || !dataUri.startsWith('data:')) {
    return null;
  }

  try {
    const commaIdx = dataUri.indexOf(',');
    if (commaIdx === -1) return null;

    const header = dataUri.slice(0, commaIdx);
    const body = dataUri.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;,]+)/i);
    const mime = mimeMatch ? mimeMatch[1].trim() : 'application/pdf';

    const byteString = atob(body.replace(/\s+/g, ''));
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }

    const blob = new Blob([bytes], { type: mime });
    const blobUrl = URL.createObjectURL(blob);

    return {
      blobUrl,
      mime,
      isPdf: mime.toLowerCase().includes('pdf'),
      isCreated: true,
    };
  } catch (err) {
    console.error('Failed to convert data URI to Blob:', err);
    return null;
  }
};

export const getBackendDocumentUrl = (guestId) => {
  const base = (api.defaults.baseURL || '').replace(/\/$/, '');
  return `${base}/guests/${guestId}/work-order-document`;
};

/**
 * Resolve a guest's work order document (either from preloaded Data URL or backend endpoint)
 * into a browser-safe Blob URL and open the preview modal.
 */
export const loadGuestDocumentForPreview = async (guest) => {
  if (!guest) return null;

  const title = `Surat Rekomendasi / Izin Kerja - ${guest.name || 'Vendor'}`;
  const safeName = (guest.name || 'vendor').replace(/[^a-zA-Z0-9_-]/g, '_');

  // Case 1: Document Data URL already present (e.g. from Detail Modal)
  if (guest.work_order_document_url) {
    const rawUrl = guest.work_order_document_url;
    if (rawUrl.startsWith('data:')) {
      const info = dataUriToBlobInfo(rawUrl);
      if (info) {
        return {
          src: info.blobUrl,
          isPdf: info.isPdf,
          mime: info.mime,
          externalUrl: guest.id ? getBackendDocumentUrl(guest.id) : info.blobUrl,
          downloadName: info.isPdf ? `Surat_Rekomendasi_${safeName}.pdf` : `Surat_Rekomendasi_${safeName}.jpg`,
          title,
          revokeOnClose: true,
        };
      }
    }

    const isPdf = rawUrl.toLowerCase().includes('.pdf') || rawUrl.toLowerCase().includes('application/pdf');
    return {
      src: rawUrl,
      isPdf,
      externalUrl: rawUrl,
      downloadName: isPdf ? `Surat_Rekomendasi_${safeName}.pdf` : `Surat_Rekomendasi_${safeName}.jpg`,
      title,
      revokeOnClose: false,
    };
  }

  // Case 2: Only has_work_order_document flag is present -> fetch Blob from backend API
  if (guest.id) {
    const backendUrl = getBackendDocumentUrl(guest.id);
    try {
      const res = await api.get(`/guests/${guest.id}/work-order-document`, {
        responseType: 'blob',
        timeout: 30000,
      });
      const blob = res.data;
      const mime = blob.type || 'application/pdf';
      const isPdf = mime.toLowerCase().includes('pdf');
      const blobUrl = URL.createObjectURL(blob);

      return {
        src: blobUrl,
        isPdf,
        mime,
        externalUrl: backendUrl,
        downloadName: isPdf ? `Surat_Rekomendasi_${safeName}.pdf` : `Surat_Rekomendasi_${safeName}.jpg`,
        title,
        revokeOnClose: true,
      };
    } catch (err) {
      console.error('Gagal memuat dokumen surat via blob, fallback ke URL backend:', err);
      return {
        src: backendUrl,
        isPdf: true,
        externalUrl: backendUrl,
        downloadName: `Surat_Rekomendasi_${safeName}.pdf`,
        title,
        revokeOnClose: false,
      };
    }
  }

  return null;
};
