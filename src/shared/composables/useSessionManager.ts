import { useEffect, useRef } from 'react';
import { apiClient } from '@/lib/apiClient';
import { logoutRedirect } from '@/utils/authHelpers';
import { isLocalAuth } from '@/lib/authMode';
import { isPublicPath } from '@/utils/publicRoutes';

interface Options {
  timeoutMs?: number;
  validateIntervalMs?: number;
}

export function useSessionManager(opts: Options = {}) {
  const validateIntervalMs = opts.validateIntervalMs ?? 5 * 60 * 1000; // 5min
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    // Modo local: a sessão vive em cookies httpOnly e o apiClient renova/encerra no 401; não há validação periódica no barramento.
    if (isLocalAuth()) return;
    const rawPath = window.location.pathname || '/';
    const rawHash = window.location.hash ? window.location.hash.replace(/^#\/?/, '/') : '';
    const path = rawHash ? (rawHash.startsWith('/') ? rawHash : '/' + rawHash) : rawPath;
    const isPublic = isPublicPath(path);

    if (isPublic) return; // Do not boot session manager for these routes

    // Periodic backend session validation only. Removed idle/inactivity logout.
    intervalRef.current = window.setInterval(async () => {
      try {
        const base = import.meta.env.VITE_API_AUTH || import.meta.env.VITE_API_BASE || '';
        const res = await apiClient<any>(`${base.replace(/\/$/, '')}/auth/validar`, { 
          method: 'GET',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            Pragma: 'no-cache',
            Expires: '0'
          },
          cache: 'no-store'
        });
        if (!res) {
          void logoutRedirect({ runHandlers: false });
        }
      } catch {
        // if validation fails, logout
        void logoutRedirect({ runHandlers: false });
      }
    }, validateIntervalMs);

    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, [validateIntervalMs]);
}

export default useSessionManager;
