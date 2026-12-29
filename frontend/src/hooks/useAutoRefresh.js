import { useEffect, useRef } from 'react';

const CHANNEL_NAME = 'buku_tamu_live_sync';
const STORAGE_PING_KEY = 'buku_tamu_sync_ping';

let sharedChannel = null;
const getBroadcastChannel = () => {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedChannel;
};

export const notifyLiveDataChange = (topic = 'all') => {
  const payload = { topic, at: Date.now(), nonce: Math.random() };

  const ch = getBroadcastChannel();
  if (ch) {
    try {
      ch.postMessage(payload);
    } catch {
      // Ignore BroadcastChannel errors
    }
  }

  try {
    localStorage.setItem(STORAGE_PING_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode errors
  }
};

/**
 * Silently refreshes page data in the background without blocking UI or losing scroll/state.
 * Updates instantly across same-origin windows via BroadcastChannel + storage events,
 * and polls periodically for cross-device / split-domain updates.
 */
export const useAutoRefresh = (
  onRefresh,
  { intervalMs = 5000, enabled = true, minFocusGapMs = 1500 } = {}
) => {
  const callbackRef = useRef(onRefresh);
  const inFlightRef = useRef(false);
  const lastRunRef = useRef(0);

  useEffect(() => {
    callbackRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled) return undefined;

    let queued = false;
    const trigger = async (force = false) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (inFlightRef.current) {
        if (force) queued = true;
        return;
      }

      const now = Date.now();
      if (!force && now - lastRunRef.current < minFocusGapMs) return;

      inFlightRef.current = true;
      lastRunRef.current = now;
      try {
        await callbackRef.current?.();
      } finally {
        inFlightRef.current = false;
        if (queued) {
          queued = false;
          trigger(true);
        }
      }
    };

    const intervalId = setInterval(() => {
      trigger(true);
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        trigger(false);
      }
    };

    const handleFocus = () => {
      trigger(false);
    };

    const handleStorage = (e) => {
      if (e.key === STORAGE_PING_KEY) {
        trigger(true);
      }
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);

    let listenerChannel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        listenerChannel = new BroadcastChannel(CHANNEL_NAME);
        listenerChannel.onmessage = () => {
          trigger(true);
        };
      } catch {
        listenerChannel = null;
      }
    }

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (listenerChannel) {
        try {
          listenerChannel.close();
        } catch {
          // Ignore close error
        }
      }
    };
  }, [enabled, intervalMs, minFocusGapMs]);
};

export default useAutoRefresh;
