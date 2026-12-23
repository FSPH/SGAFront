import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { adminService, Ticket } from '@/services/adminService';
import { SummaryBadges } from './TicketHistoryBadges';
import { TicketDetailsAside } from './TicketDetailsAside';
import { formatDateTime, formatMinutes, formatOperator, historyStatus } from './ticketHistoryLogic';

interface AdminTicketsProps {
  unitId?: number;
  serviceId?: number;
  /** Busca por senha, usuário ou serviço (aplicada no servidor). */
  search?: string;
  /** Início e fim do período (ISO 8601). */
  from?: string;
  to?: string;
}

const PAGE_SIZE = 10;
const GRID = 'lg:grid lg:grid-cols-[0.7fr_1.4fr_1.2fr_0.6fr_1.1fr_0.9fr_0.9fr_0.6fr_0.8fr] lg:gap-2';

export const AdminTickets: React.FC<AdminTicketsProps> = ({ unitId, serviceId, search = '', from, to }) => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [selected, setSelected] = useState<Ticket | null>(null);

  const fetchTickets = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await adminService.getTickets({
        page,
        limit: PAGE_SIZE,
        search: search.trim(),
        unitId,
        serviceId,
        from,
        to,
      });
      setTickets(data.tickets);
      setTotalPages(Math.max(1, data.pages));
      setTotalItems(data.total);
    } catch (error) {
      console.error('Error fetching tickets:', error);
    } finally {
      setIsLoading(false);
    }
  }, [page, search, unitId, serviceId, from, to]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1);
  }, [search, unitId, serviceId, from, to]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchTickets();
  }, [fetchTickets]);

  return (
    <div className="flex flex-col items-start gap-4 lg:flex-row">
      <section aria-label="Tabela de histórico de atendimentos" className="w-full min-w-0 flex-1 rounded-[14px] border border-border bg-card px-4 pb-2.5 pt-1.5">
        <div aria-hidden="true" className={`hidden py-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500 ${GRID}`}>
          <span>Senha</span><span>Usuário</span><span>Serviço</span><span>Data e hora</span><span>Status</span><span>Iniciou por</span><span>Finalizou por</span><span>Espera</span><span>Atendimento</span>
        </div>

        {isLoading && tickets.length === 0 && (
          <p role="status" className="py-8 text-center text-sm text-muted-foreground">Carregando…</p>
        )}
        {!isLoading && tickets.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">Nenhum ticket encontrado.</p>
        )}

        <ul className="flex flex-col">
          {tickets.map((t) => {
            const st = historyStatus(t.status);
            const on = selected?.id === t.id;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`Ver detalhes da senha ${t.ticket_number}`}
                  onClick={() => setSelected(t)}
                  className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border-t border-slate-100 px-1.5 py-[11px] text-left text-[13px] first:border-t-0 ${GRID} ${on ? 'bg-accent/50' : 'hover:bg-muted/60'}`}
                >
                  <span className="flex flex-col gap-1">
                    <strong>{t.ticket_number}</strong>
                    {t.summary && <SummaryBadges summary={t.summary} />}
                  </span>
                  <span className={t.customer_name ? 'font-bold' : 'italic text-slate-500'}>{t.customer_name?.trim() || 'Não informado'}</span>
                  <span>{t.service_name}</span>
                  <span>{formatDateTime(t.created_at)}</span>
                  <span><span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${st.chip}`}>{st.label}</span></span>
                  <span>{formatOperator(t.summary?.started_by)}</span>
                  <span>{formatOperator(t.summary?.finished_by)}</span>
                  <span>{formatMinutes(t.summary?.total_wait_min)}</span>
                  <span>{formatMinutes(t.summary?.total_service_min)}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <nav aria-label="Paginação do histórico" className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <span className="text-xs text-muted-foreground">Mostrando {tickets.length} de {totalItems} registros</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Página anterior" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}
              className="flex size-9 items-center justify-center rounded-full border border-input bg-white disabled:opacity-40">
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span className="rounded-full border border-input bg-white px-3 py-1.5 text-xs font-bold tabular-nums">{page} / {totalPages}</span>
            <button type="button" aria-label="Próxima página" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}
              className="flex size-9 items-center justify-center rounded-full border border-input bg-white disabled:opacity-40">
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </nav>
      </section>

      {selected && <TicketDetailsAside ticket={selected} onClose={() => setSelected(null)} />}
    </div>
  );
};
