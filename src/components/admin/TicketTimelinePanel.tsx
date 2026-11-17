import React, { useCallback, useEffect, useState } from 'react';
import { adminService } from '@/services/adminService';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import type { StepSegmentDTO, Ticket, TicketTimelineDTO } from '@/shared/types';
import { AlertTriangle, History, RefreshCw } from 'lucide-react';
import { EstimatedBadge, SummaryBadges } from './TicketHistoryBadges';
import {
  buildLegacyItems, formatMinutes, formatOperator, formatTimestamp, toTimelineItems, type TimelineItem,
} from './ticketHistoryLogic';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: TicketTimelineDTO };

const DOT_BY_TYPE: Record<string, string> = {
  created: 'bg-slate-400',
  called: 'bg-orange-500',
  recalled: 'bg-orange-400',
  started: 'bg-green-600',
  paused: 'bg-amber-500',
  resumed: 'bg-green-500',
  finished: 'bg-emerald-600',
  absent: 'bg-amber-600',
  cancelled: 'bg-slate-500',
  forwarded: 'bg-blue-500',
  lost: 'bg-red-600',
  admin_skipped: 'bg-violet-500',
  admin_reverted: 'bg-fuchsia-500',
};

interface Props {
  ticket: Pick<Ticket, 'id' | 'created_at' | 'called_at' | 'started_at' | 'finished_at'>;
}

/** Rastreabilidade da senha: resumo, etapas e linha do tempo. Falha local: não afeta o restante do modal. */
export const TicketTimelinePanel: React.FC<Props> = ({ ticket }) => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const ticketId = ticket.id;

  const load = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((a) => a + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    adminService
      .getTicketTimeline(ticketId)
      .then((data) => { if (!cancelled) setState({ status: 'ready', data }); })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    return () => { cancelled = true; };
  }, [ticketId, attempt]);

  return (
    <section aria-labelledby="ticket-timeline-title" className="mb-6 sm:mb-8">
      <h3 id="ticket-timeline-title" className="flex items-center gap-2 mb-4 text-slate-700 font-bold text-xs sm:text-sm uppercase tracking-widest">
        <History className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" /> Rastreabilidade
      </h3>

      {state.status === 'loading' && (
        <div role="status" aria-live="polite" className="space-y-3">
          <span className="sr-only">Carregando histórico da senha...</span>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}

      {state.status === 'error' && (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-red-200 bg-red-50 text-red-800">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            Não foi possível carregar o histórico desta senha.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={load} className="bg-white">
            <RefreshCw className="w-4 h-4" aria-hidden="true" /> Tentar novamente
          </Button>
        </div>
      )}

      {state.status === 'ready' && <TimelineContent data={state.data} ticket={ticket} />}
    </section>
  );
};

const TimelineContent: React.FC<{ data: TicketTimelineDTO; ticket: Props['ticket'] }> = ({ data, ticket }) => {
  const { summary, steps, events } = data;
  const isLegacy = events.length === 0;
  const items = isLegacy ? buildLegacyItems(ticket) : toTimelineItems(events);

  return (
    <div className="space-y-6">
      <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-100">
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <h4 className="text-xs font-bold text-slate-600 uppercase tracking-widest">Resumo</h4>
          <SummaryBadges summary={summary} />
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
          <Stat label="Iniciou por" value={formatOperator(summary.started_by)} />
          <Stat label="Finalizou por" value={formatOperator(summary.finished_by)} />
          <Stat label="Espera total" value={formatMinutes(summary.total_wait_min)} />
          <Stat label="Atendimento líquido" value={formatMinutes(summary.total_service_min)} />
          <Stat label="Pausa" value={formatMinutes(summary.total_paused_min)} />
          <Stat label="Tempo total" value={formatMinutes(summary.total_elapsed_min)} />
          <Stat label="Rechamadas" value={String(summary.recalls)} />
          <Stat label="Transferências" value={String(summary.transfers)} />
        </dl>
      </div>

      {steps.length > 0 && (
        <div>
          <h4 className="mb-3 text-xs font-bold text-slate-600 uppercase tracking-widest">Etapas</h4>
          <ul className="space-y-3">
            {steps.map((s) => <StepCard key={s.step} step={s} />)}
          </ul>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <h4 className="text-xs font-bold text-slate-600 uppercase tracking-widest">Linha do tempo</h4>
          {isLegacy && items.length > 0 && <EstimatedBadge />}
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-slate-500 font-medium">Nenhum evento registrado para esta senha.</p>
        ) : (
          <ol className="relative ml-2 border-l-2 border-slate-200 space-y-4" aria-label="Eventos da senha em ordem cronológica">
            {items.map((it) => <TimelineRow key={it.key} item={it} />)}
          </ol>
        )}
      </div>
    </div>
  );
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{label}</dt>
    <dd className="text-sm font-bold text-slate-800 break-words">{value}</dd>
  </div>
);

const StepCard: React.FC<{ step: StepSegmentDTO }> = ({ step }) => (
  <li className="p-4 rounded-2xl border border-slate-200 bg-white">
    <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
      <span className="font-extrabold text-slate-800 text-sm">
        {step.step}. {step.step_name}
        <span className="font-semibold text-slate-500"> · {step.room_name?.trim() || 'sem sala'}</span>
      </span>
      {step.anomalous && (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide border bg-red-50 text-red-800 border-red-300">
          <AlertTriangle className="w-3 h-3" aria-hidden="true" /> anômala
        </span>
      )}
    </div>
    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2">
      <Stat label="Iniciou" value={formatOperator(step.start_operator)} />
      <Stat label="Encerrou" value={formatOperator(step.end_operator)} />
      <Stat label="Espera" value={formatMinutes(step.wait_min)} />
      <Stat label="Resposta" value={formatMinutes(step.response_min)} />
      <Stat label="Pausa" value={formatMinutes(step.paused_min)} />
      <Stat label="Atendimento líquido" value={formatMinutes(step.net_service_min)} />
    </dl>
  </li>
);

const TimelineRow: React.FC<{ item: TimelineItem }> = ({ item }) => {
  const meta = [
    item.operator !== '—' ? item.operator : null,
    item.room,
    item.step,
  ].filter(Boolean) as string[];
  return (
    <li className="relative pl-6">
      <span
        aria-hidden="true"
        className={`absolute -left-[7px] top-1.5 w-3 h-3 rounded-full ring-2 ring-white ${DOT_BY_TYPE[item.type] ?? 'bg-slate-400'}`}
      />
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-sm font-bold text-slate-800">
          {item.label}
          {item.estimated && <span className="ml-2 text-[11px] font-semibold text-slate-600">(estimado)</span>}
        </span>
        <span className="text-xs font-mono text-slate-600">
          <time dateTime={item.occurredAt}>{formatTimestamp(item.occurredAt)}</time>
          {item.elapsed && <span className="ml-2 font-bold text-slate-700">{item.elapsed}</span>}
        </span>
      </div>
      {meta.length > 0 && <p className="text-xs text-slate-600 font-medium">{meta.join(' · ')}</p>}
      {item.reason && <p className="text-xs text-slate-600 italic">Motivo: {item.reason}</p>}
    </li>
  );
};
