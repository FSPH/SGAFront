import { useCallback, useEffect, useRef, useState } from "react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { TicketTrackingSchema, type TicketTracking } from "@/shared/ticketTracking";

export type TrackingState = { loading: boolean; notFound: boolean; error: boolean; ticket: TicketTracking | null };

/**
 * Acompanhamento da senha: carrega e atualiza por WebSocket (sem piscar a tela) com varredura de segurança
 * (10 s sem conexão, 40 s com). 404 = senha não encontrada; falha de rede mantém o último dado e avisa.
 */
export function useTicketTracking(ticketId: string | undefined): TrackingState {
  const [state, setState] = useState<TrackingState>({ loading: true, notFound: false, error: false, ticket: null });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    if (!ticketId) { setState({ loading: false, notFound: true, error: false, ticket: null }); return; }
    try {
      const res = await fetch(`/api/tickets/${encodeURIComponent(ticketId)}?t=${Date.now()}`, { cache: "no-store" });
      if (!alive.current) return;
      if (res.status === 404 || res.status === 400) { setState({ loading: false, notFound: true, error: false, ticket: null }); return; }
      if (!res.ok) throw new Error(String(res.status));
      const parsed = TicketTrackingSchema.safeParse(await res.json());
      if (!alive.current) return;
      if (!parsed.success) throw new Error("formato");
      setState({ loading: false, notFound: false, error: false, ticket: parsed.data });
    } catch {
      if (alive.current) setState((s) => ({ ...s, loading: false, error: true }));
    }
  }, [ticketId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const { isConnected } = useWebSocket((m) => {
    if (["ticket_created", "ticket_called", "ticket_started", "ticket_finished", "ticket_next_step"].includes(m.type)) void load();
  }, { resource: { ticketId } });
  useEffect(() => {
    const t = setInterval(() => void load(), isConnected ? 40_000 : 10_000);
    return () => clearInterval(t);
  }, [isConnected, load]);

  return state;
}
