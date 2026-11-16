import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/apiClient';
import { operatorService } from '@/services/operatorService';
import { registerBeforeLogout } from '@/utils/authHelpers';
import { useIdleTimer } from '@/hooks/useIdleTimer';
import type { HeartbeatReason, OccupancySettings } from '@/shared/types';

export const DEFAULT_HEARTBEAT_INTERVAL_S = 15;
/** Falhas seguidas de heartbeat (rede/5xx) até avisar o operador sobre a conexão. */
export const HEARTBEAT_FAILURES_BEFORE_WARNING = 3;

export const LEAVE_MESSAGES = {
  released: 'Sua vaga nesta sala foi liberada (pelo administrador ou por outra sessão sua).',
  expired: 'Sua ocupação expirou por falta de conexão.',
  inactive: 'Esta sala foi desativada.',
  notOccupant: 'Você não ocupa mais esta sala.',
  notFound: 'Esta sala não existe mais.',
  idle: 'Você foi desconectado da sala por inatividade.',
  forced: 'Sua sessão nesta sala foi liberada pelo administrador.',
} as const;

export type ClaimResult = 'ok' | 'full' | 'inactive' | 'not_found' | 'other_room' | 'invalid_session' | 'error';

interface AlertConfig {
  title: string;
  description: string;
  type: 'error' | 'warning' | 'info' | 'success' | 'confirm';
}

export interface UseRoomOccupancyOptions {
  /** Id do operador logado (capturado; nunca relido do storage tarde demais). */
  userId: number | null;
  operatorName: string;
  /** Estado do WebSocket único da página: reconexão dispara um heartbeat imediato. */
  isConnected: boolean;
  showAlert: (config: AlertConfig) => void;
  /** Chamado ao sair da sala (limpar tickets/fila/histórico da tela). */
  onLeaveRoom?: () => void;
  /**
   * Suspende a liberação por ociosidade (ex.: operador com senha em atendimento, que pode ficar
   * minutos sem mexer no mouse). O heartbeat continua normalmente.
   */
  suspendIdle?: boolean;
}

interface WsMessage {
  type: string;
  [key: string]: unknown;
}

function leaveMessageForReason(reason: HeartbeatReason | undefined): { title: string; description: string } {
  switch (reason) {
    case 'released':
      return { title: 'Sala liberada', description: LEAVE_MESSAGES.released };
    case 'expired':
      return { title: 'Sala liberada', description: LEAVE_MESSAGES.expired };
    case 'inactive':
      return { title: 'Sala desativada', description: LEAVE_MESSAGES.inactive };
    default: // inclui 'full' (nunca emitido pelo backend) e reasons desconhecidos
      return { title: 'Sala liberada', description: LEAVE_MESSAGES.notOccupant };
  }
}

/**
 * Ocupação de sala pelo operador: claim, release, heartbeat, ociosidade e
 * reação a eventos de WebSocket. Regras centrais:
 * - o heartbeat NUNCA faz claim; `occupant:false` sempre tira o operador da sala;
 * - erro de rede/5xx no heartbeat NÃO tira o operador da sala (retry no próximo beat);
 * - o release usa o id da sala capturado, nunca relê estado/storage depois.
 */
export function useRoomOccupancy({ userId, operatorName, isConnected, showAlert, onLeaveRoom, suspendIdle = false }: UseRoomOccupancyOptions) {
  const [selectedRoom, setSelectedRoomState] = useState<number | null>(null);
  const [connectionWarning, setConnectionWarning] = useState(false);
  const [settings, setSettings] = useState<OccupancySettings>({
    idle_timeout_s: 0,
    idle_warning_s: 0,
    heartbeat_interval_s: DEFAULT_HEARTBEAT_INTERVAL_S,
  });

  // Refs: leitura síncrona em handlers/timers sem recriar listeners.
  const roomIdRef = useRef<number | null>(null);
  const userIdRef = useRef<number | null>(userId);
  const showAlertRef = useRef(showAlert);
  const onLeaveRef = useRef(onLeaveRoom);
  const idleRef = useRef(false);
  const failuresRef = useRef(0);
  const inFlightRef = useRef<number | null>(null);
  const claimingRef = useRef(false);
  const wasConnectedRef = useRef(isConnected);

  useLayoutEffect(() => {
    if (userId !== null) userIdRef.current = userId; // nunca zera: o id capturado sobrevive à limpeza da sessão
    showAlertRef.current = showAlert;
    onLeaveRef.current = onLeaveRoom;
  });

  const setRoom = useCallback((roomId: number | null) => {
    roomIdRef.current = roomId;
    setSelectedRoomState(roomId);
  }, []);

  /** Libera no servidor. Usa SEMPRE o id recebido; falhas apenas são logadas. */
  const releaseRoom = useCallback(async (roomId: number) => {
    try {
      await operatorService.releaseRoom(roomId);
    } catch (e) {
      console.error('Erro ao liberar sala:', e);
    }
  }, []);

  /** Sai da sala localmente (sem chamar a API) e avisa o operador. */
  const leaveRoomLocally = useCallback((description: string, title = 'Sala liberada') => {
    setRoom(null);
    failuresRef.current = 0;
    setConnectionWarning(false);
    onLeaveRef.current?.();
    showAlertRef.current({ title, description, type: 'warning' });
  }, [setRoom]);

  /**
   * Saída voluntária (Trocar Local): libera no servidor e volta à seleção, sem aviso.
   * Com senha chamada/em atendimento na sala o servidor recusa (409 ROOM_HAS_ACTIVE_TICKET): mostra o
   * aviso e permanece na sala (retorna false). Outras falhas (rede) só são logadas e a saída segue.
   */
  const leaveRoom = useCallback(async (): Promise<boolean> => {
    const roomId = roomIdRef.current;
    if (roomId == null) return true;
    try {
      await operatorService.releaseRoom(roomId);
    } catch (e: unknown) {
      if (e instanceof ApiError && e.status === 409 && e.code === 'ROOM_HAS_ACTIVE_TICKET') {
        showAlertRef.current({ title: 'Atendimento em andamento', description: e.message, type: 'warning' });
        return false;
      }
      console.error('Erro ao liberar sala:', e);
    }
    if (roomIdRef.current === roomId) {
      setRoom(null);
      failuresRef.current = 0;
      setConnectionWarning(false);
      onLeaveRef.current?.();
    }
    return true;
  }, [setRoom]);

  /** Ocupa a sala. A seleção só muda em sucesso; falha de rede nunca limpa nada. */
  const claimRoom = useCallback(async (roomId: number): Promise<ClaimResult> => {
    if (userIdRef.current === null) {
      showAlertRef.current({
        title: 'Sessão inválida',
        description: 'Não foi possível identificar o usuário logado.',
        type: 'error',
      });
      return 'invalid_session';
    }
    if (claimingRef.current) return 'error';
    claimingRef.current = true;
    try {
      await operatorService.claimRoom(roomId, operatorName);
      failuresRef.current = 0;
      setConnectionWarning(false);
      setRoom(roomId);
      return 'ok';
    } catch (error: unknown) {
      console.error('Erro ao reivindicar sala:', error);
      if (error instanceof ApiError && error.status === 409 && error.code === 'ROOM_FULL') {
        showAlertRef.current({ title: 'Sala Ocupada', description: 'Esta sala já atingiu o limite de operadores.', type: 'error' });
        return 'full';
      }
      if (error instanceof ApiError && error.status === 409 && error.code === 'ROOM_INACTIVE') {
        showAlertRef.current({ title: 'Sala desativada', description: 'Esta sala está desativada e não pode ser ocupada.', type: 'error' });
        return 'inactive';
      }
      if (error instanceof ApiError && error.status === 409 && error.code === 'ALREADY_IN_OTHER_ROOM') {
        showAlertRef.current({ title: 'Atendimento em andamento', description: error.message, type: 'error' });
        return 'other_room';
      }
      if (error instanceof ApiError && error.status === 404) {
        showAlertRef.current({ title: 'Sala não encontrada', description: 'Esta sala não existe mais.', type: 'error' });
        return 'not_found';
      }
      const description = error instanceof ApiError
        ? error.message
        : 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
      showAlertRef.current({ title: 'Erro ao ocupar sala', description, type: 'error' });
      return 'error';
    } finally {
      claimingRef.current = false;
    }
  }, [operatorName, setRoom]);

  const applySettings = useCallback((next: Partial<OccupancySettings> | undefined | null) => {
    if (!next) return;
    setSettings((prev) => {
      const merged: OccupancySettings = {
        idle_timeout_s: next.idle_timeout_s ?? prev.idle_timeout_s,
        idle_warning_s: next.idle_warning_s ?? prev.idle_warning_s,
        heartbeat_interval_s: next.heartbeat_interval_s && next.heartbeat_interval_s > 0
          ? next.heartbeat_interval_s
          : prev.heartbeat_interval_s,
      };
      return merged.idle_timeout_s === prev.idle_timeout_s
        && merged.idle_warning_s === prev.idle_warning_s
        && merged.heartbeat_interval_s === prev.heartbeat_interval_s
        ? prev
        : merged;
    });
  }, []);

  const beat = useCallback(async () => {
    const roomId = roomIdRef.current;
    if (roomId == null || inFlightRef.current === roomId) return;
    inFlightRef.current = roomId;
    try {
      const res = await operatorService.heartbeat(roomId, idleRef.current);
      if (roomIdRef.current !== roomId) return;
      failuresRef.current = 0;
      setConnectionWarning(false);
      applySettings(res.settings);
      if (!res.occupant) {
        // Sem auto-claim: quem tirou o operador da sala (admin, expiração, desativação) decide.
        const { title, description } = leaveMessageForReason(res.reason);
        leaveRoomLocally(description, title);
      }
    } catch (error: unknown) {
      if (roomIdRef.current !== roomId) return;
      if (error instanceof ApiError && error.status === 404) {
        leaveRoomLocally(LEAVE_MESSAGES.notFound);
        return;
      }
      // Rede/5xx: a vaga NÃO foi perdida até prova em contrário. Tenta de novo no próximo beat.
      failuresRef.current += 1;
      if (failuresRef.current >= HEARTBEAT_FAILURES_BEFORE_WARNING) setConnectionWarning(true);
    } finally {
      if (inFlightRef.current === roomId) inFlightRef.current = null;
    }
  }, [applySettings, leaveRoomLocally]);

  // Beat ao entrar na sala (também traz os parâmetros de ociosidade) e a cada heartbeat_interval_s.
  const heartbeatMs = Math.max(1, settings.heartbeat_interval_s) * 1000;
  useEffect(() => {
    if (selectedRoom == null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void beat();
  }, [selectedRoom, beat]);

  useEffect(() => {
    if (selectedRoom == null) return;
    const interval = setInterval(() => void beat(), heartbeatMs);
    return () => clearInterval(interval);
  }, [selectedRoom, heartbeatMs, beat]);

  // Reconexão do WebSocket: beat imediato para revalidar a vaga.
  useEffect(() => {
    const reconnected = isConnected && !wasConnectedRef.current;
    wasConnectedRef.current = isConnected;
    if (reconnected && roomIdRef.current != null) void beat();
  }, [isConnected, beat]);

  // Voltar à aba / restaurar do bfcache: beat imediato (o navegador pode ter pausado os timers).
  useEffect(() => {
    if (selectedRoom == null) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void beat();
    };
    const onPageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) void beat();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [selectedRoom, beat]);

  // Ociosidade: aviso em idle_warning_s, liberação em idle_timeout_s (0 desabilita).
  const { isWarning: idleWarning, reset: confirmPresence } = useIdleTimer({
    warnAfterMs: settings.idle_warning_s * 1000,
    timeoutMs: settings.idle_timeout_s * 1000,
    enabled: selectedRoom != null && settings.idle_timeout_s > 0 && !suspendIdle,
    onTimeout: () => {
      const roomId = roomIdRef.current;
      if (roomId == null) return;
      leaveRoomLocally(LEAVE_MESSAGES.idle);
      void releaseRoom(roomId);
    },
  });
  useLayoutEffect(() => {
    idleRef.current = idleWarning;
  }, [idleWarning]);

  // Fechar a aba/navegar: release com keepalive usando o id capturado; unmount também libera.
  useEffect(() => {
    const handlePageHide = () => {
      const roomId = roomIdRef.current;
      if (roomId != null && userIdRef.current !== null) void releaseRoom(roomId);
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      const roomId = roomIdRef.current;
      if (roomId != null) {
        roomIdRef.current = null;
        void releaseRoom(roomId);
      }
    };
  }, [releaseRoom]);

  // Logout: libera a vaga ANTES de a sessão ser limpa.
  useEffect(() => {
    return registerBeforeLogout(async () => {
      const roomId = roomIdRef.current;
      if (roomId == null) return;
      roomIdRef.current = null;
      await releaseRoom(roomId);
    });
  }, [releaseRoom]);

  /** Eventos do WebSocket único da página que afetam a MINHA ocupação / parâmetros. */
  const handleWsMessage = useCallback((message: WsMessage) => {
    if (message.type === 'settings_updated') {
      applySettings(message.settings as Partial<OccupancySettings> | undefined);
      return;
    }
    const roomId = roomIdRef.current;
    if (roomId == null || Number(message.room_id) !== roomId) return;

    if (message.type === 'room_state' && (message.is_active === false || message.is_active === 0)) {
      leaveRoomLocally(LEAVE_MESSAGES.inactive, 'Sala desativada');
      return;
    }
    if (message.type !== 'room_released' || (!message.forced && !message.expired)) return;

    const me = userIdRef.current;
    const affected = message.operator_id;
    const targetsMe = affected == null || (me !== null && String(affected) === String(me));
    if (!targetsMe) return;
    // Defesa contra evento atrasado: se a lista completa ainda me traz como ocupante, nada a fazer.
    const occupants = Array.isArray(message.occupants) ? (message.occupants as { operator_id: number }[]) : null;
    if (occupants && me !== null && occupants.some((o) => String(o.operator_id) === String(me))) return;

    if (message.reason === 'room_deactivated') {
      leaveRoomLocally(LEAVE_MESSAGES.inactive, 'Sala desativada');
      return;
    }
    leaveRoomLocally(message.forced ? LEAVE_MESSAGES.forced : LEAVE_MESSAGES.expired);
  }, [applySettings, leaveRoomLocally]);

  return {
    selectedRoom,
    claimRoom,
    leaveRoom,
    leaveRoomLocally,
    releaseRoom,
    handleWsMessage,
    idleWarning,
    confirmPresence,
    connectionWarning,
    settings,
  };
}
