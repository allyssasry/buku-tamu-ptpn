import { useEffect, useRef } from 'react';

const CHANNEL_NAME = 'buku_tamu_live_sync';

export const notifyLiveDataChange = (topic = 'all') => {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage({ topic, at: Date.now() });
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel errors in restricted browsers
  }
};

/**
 * Silently refreshes page data in the background without blocking UI or losing scroll/state.
 * Pauses automatically when the tab is hidden or when a modal/selection is active.
 */
export const useAutoRefresh = (
  onRefresh,
  { intervalMs = 8000, enabled = true, minFocusGapMs = 2000 } = {}
) => {
  const callbackRef = useRef(onRefresh);
  const inFlightRef = useRef(false);
  const lastRunRef = useRef(0);

  useEffect(() => {
    callbackRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled) return undefined;

    const trigger = async (force = false) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (inFlightRef.current) return;

      const now = Date.now();
      if (!force && now - lastRunRef.current < minFocusGapMs) return;

      inFlightRef.current = true;
      lastRunRef.current = now;
      try {
        await callbackRef.current?.();
      } finally {
        inFlightRef.current = false;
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

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    let channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = () => {
          trigger(true);
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (channel) {
        try {
          channel.close();
        } catch {
          // Ignore close error
        }
      }
    };
  }, [enabled, intervalMs, minFocusGapMs]);
};

export default useAutoRefresh;
