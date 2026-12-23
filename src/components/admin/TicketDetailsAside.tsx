import React from 'react';
import { useEscapeClose } from '@/components/admin/crud/useEscapeClose';
import { X } from 'lucide-react';
import type { Ticket } from '@/services/adminService';
import { TicketTimelinePanel } from '@/components/admin/TicketTimelinePanel';
import { historyStatus } from './ticketHistoryLogic';

const time = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '–';

const Field: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 font-bold">{value}</dd>
  </div>
);

interface Props {
  ticket: Ticket;
  onClose: () => void;
}

/** Painel lateral "Detalhes do atendimento" do Histórico: dados da senha e rastreabilidade (resumo, etapas e linha do tempo). */
export const TicketDetailsAside: React.FC<Props> = ({ ticket, onClose }) => {
  const st = historyStatus(ticket.status);
  useEscapeClose(onClose);
  return (
    <aside aria-label="Detalhes do atendimento" className="flex w-full flex-none flex-col gap-3.5 rounded-2xl border border-border bg-card p-[22px] lg:w-[360px]">
      <div className="flex items-center gap-2.5">
        <span className="flex-1 text-xs font-extrabold uppercase tracking-[0.06em] text-slate-500">Detalhes do atendimento</span>
        <button type="button" aria-label="Recolher painel" onClick={onClose} className="flex size-[34px] flex-none items-center justify-center rounded-full bg-background">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        <strong className="text-[26px] text-secondary-foreground">{ticket.ticket_number}</strong>
        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${st.chip}`}>{st.label}</span>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">Usuário</span>
        <strong className="text-[15px]">{ticket.customer_name?.trim() || <span className="font-normal italic text-slate-500">Não informado</span>}</strong>
      </div>

      <dl className="m-0 grid grid-cols-2 gap-3 text-[13px]">
        <Field label="Unidade" value={ticket.unit_name || '–'} />
        <Field label="Serviço" value={ticket.service_name || '–'} />
        <Field label="Local / sala" value={ticket.room_name || 'Aguardando definição'} />
        <Field label="Tipo de atendimento" value={ticket.is_priority === 1 ? 'Prioritário' : 'Normal'} />
        <Field label="Gerada em" value={time(ticket.created_at)} />
        <Field label="Chamada em" value={time(ticket.called_at)} />
        <Field label="Iniciada em" value={time(ticket.started_at)} />
        <Field label="Finalizada em" value={time(ticket.finished_at)} />
      </dl>

      {ticket.notes && (
        <div className="rounded-xl bg-background p-3 text-[13px] leading-relaxed text-slate-700">
          <strong className="mb-1 block text-xs uppercase tracking-wide text-slate-500">Notas do atendimento</strong>
          <p className="whitespace-pre-wrap">{ticket.notes}</p>
        </div>
      )}

      <TicketTimelinePanel key={ticket.id} ticket={ticket} />
    </aside>
  );
};
