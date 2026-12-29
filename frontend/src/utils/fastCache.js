const FAST_CACHE_PREFIX = 'bt_fast_cache_';
const DEFAULT_MAX_AGE_MS = 10 * 60 * 1000; // 10 menit

export const readFastCache = (key, maxAgeMs = DEFAULT_MAX_AGE_MS) => {
  try {
    const raw = sessionStorage.getItem(`${FAST_CACHE_PREFIX}${key}`);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !('data' in parsed)) {
      return null;
    }

    if (maxAgeMs > 0 && parsed.ts && Date.now() - parsed.ts > maxAgeMs) {
      return null;
    }

    return parsed.data;
  } catch {
    return null;
  }
};

export const writeFastCache = (key, data) => {
  try {
    sessionStorage.setItem(
      `${FAST_CACHE_PREFIX}${key}`,
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {
    // Ignore storage quota errors silently
  }
};

export const removeFastCache = (key) => {
  try {
    sessionStorage.removeItem(`${FAST_CACHE_PREFIX}${key}`);
  } catch {
    // Ignore storage errors
  }
};

export const clearAllFastCache = () => {
  try {
    const keysToRemove = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(FAST_CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
};
