import { useEffect, useRef } from 'react';
import { apiClient } from '@/lib/apiClient';
import { logoutRedirect } from '@/utils/authHelpers';

interface Options {
  timeoutMs?: number;
  validateIntervalMs?: number;
}

export function useSessionManager(opts: Options = {}) {
  const timeoutMs = opts.timeoutMs ?? 30 * 60 * 1000; // 30min
  const validateIntervalMs = opts.validateIntervalMs ?? 5 * 60 * 1000; // 5min
  const lastActive = useRef<number>(Date.now());
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    function mark() {
      lastActive.current = Date.now();
    }

    window.addEventListener('mousemove', mark);
    window.addEventListener('keydown', mark);
    window.addEventListener('click', mark);
    window.addEventListener('scroll', mark);

    intervalRef.current = window.setInterval(async () => {
      const idle = Date.now() - lastActive.current;
      if (idle > timeoutMs) {
        // logout
        logoutRedirect();
        return;
      }

      // periodic backend validation
      try {
        const base = import.meta.env.VITE_API_AUTH || import.meta.env.VITE_API_BASE || '';
        const res = await apiClient<any>(`${base.replace(/\/$/, '')}/auth/validar`, { method: 'GET' });
        if (!res) {
          logoutRedirect();
        }
      } catch (e) {
        // if validation fails, logout
        logoutRedirect();
      }
    }, validateIntervalMs);

    return () => {
      window.removeEventListener('mousemove', mark);
      window.removeEventListener('keydown', mark);
      window.removeEventListener('click', mark);
      window.removeEventListener('scroll', mark);
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [timeoutMs, validateIntervalMs]);
}

export default useSessionManager;
