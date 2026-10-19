import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface UseIdleTimerOptions {
  /** Inatividade (ms) até avisar. <= 0 ou >= timeoutMs: não há aviso. */
  warnAfterMs: number;
  /** Inatividade (ms) até expirar. <= 0 desabilita o timer. */
  timeoutMs: number;
  onWarn?: () => void;
  onTimeout?: () => void;
  enabled?: boolean;
}

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  'mousemove',
  'mousedown',
  'keydown',
  'touchstart',
  'pointerdown',
  'wheel',
  'scroll',
  'focus',
];

/** mousemove dispara em rajada: reagendar timers no máximo 1x por segundo. */
const MOVE_THROTTLE_MS = 1000;

/**
 * Detecta inatividade do usuário. A contagem usa DURAÇÃO local (setTimeout),
 * nunca data absoluta: mudança de relógio do SO não dispara/atrasa o timeout.
 * Qualquer atividade (mouse, teclado, toque, foco, volta à aba) cancela o aviso
 * e reinicia a contagem. Após o timeout o hook fica inerte até `enabled` ser
 * recarregado ou `reset()` ser chamado explicitamente.
 */
export function useIdleTimer({ warnAfterMs, timeoutMs, onWarn, onTimeout, enabled = true }: UseIdleTimerOptions) {
  const [isWarning, setIsWarning] = useState(false);

  // Callbacks por ref (mesmo padrão do useWebSocket): evita reiniciar timers a cada render.
  const onWarnRef = useRef(onWarn);
  const onTimeoutRef = useRef(onTimeout);
  useLayoutEffect(() => {
    onWarnRef.current = onWarn;
    onTimeoutRef.current = onTimeout;
  });

  const warnTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const timedOutRef = useRef(false);
  const lastMoveRef = useRef(0);

  const active = enabled && timeoutMs > 0;

  const clearTimers = useCallback(() => {
    clearTimeout(warnTimerRef.current);
    clearTimeout(timeoutTimerRef.current);
    warnTimerRef.current = undefined;
    timeoutTimerRef.current = undefined;
  }, []);

  const start = useCallback(() => {
    clearTimers();
    if (!active) return;
    if (warnAfterMs > 0 && warnAfterMs < timeoutMs) {
      warnTimerRef.current = setTimeout(() => {
        setIsWarning(true);
        onWarnRef.current?.();
      }, warnAfterMs);
    }
    timeoutTimerRef.current = setTimeout(() => {
      timedOutRef.current = true;
      clearTimeout(warnTimerRef.current);
      setIsWarning(false);
      onTimeoutRef.current?.();
    }, timeoutMs);
  }, [active, warnAfterMs, timeoutMs, clearTimers]);

  const reset = useCallback(() => {
    timedOutRef.current = false;
    setIsWarning(false);
    start();
  }, [start]);

  useEffect(() => {
    timedOutRef.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsWarning(false);
    if (!active) {
      clearTimers();
      return;
    }
    start();

    const onActivity = (ev: Event) => {
      if (timedOutRef.current) return;
      if (ev.type === 'mousemove') {
        const t = Date.now();
        if (t - lastMoveRef.current < MOVE_THROTTLE_MS) return;
        lastMoveRef.current = t;
      }
      setIsWarning(false);
      start();
    };
    const onVisibility = (ev: Event) => {
      if (document.visibilityState === 'visible') onActivity(ev);
    };

    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity));
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimers();
    };
  }, [active, start, clearTimers]);

  return { isWarning, reset };
}
