import React from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Clock, DoorOpen, User } from 'lucide-react';
import type { ActiveTicketDTO, MoveDirection } from '@/services/adminService';
import { PriorityBadge } from '@/components/PriorityBadge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { WAIT_STYLE, statusStyle } from './ticketFlowStyles';
import { DIRECTION_LABELS, canMove, splitHighlight, statusLabel, targetStep, ticketTimer, waitSeverity } from './ticketFlowLogic';

/** Texto com o termo buscado destacado (acessível: <mark> mantém o texto contínuo para leitores de tela). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const parts = splitHighlight(text, query);
  if (parts.length === 1 && !parts[0].match) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) =>
        p.match ? <mark key={i} className="rounded-sm bg-yellow-200 text-slate-900 px-0.5">{p.text}</mark> : <React.Fragment key={i}>{p.text}</React.Fragment>,
      )}
    </>
  );
}

/** Tempo decorrido; senhas aguardando acima do limiar ficam em âmbar/vermelho (com ícone e texto para leitores de tela). */
export function WaitTime({ ticket, now, withClock = true }: { ticket: ActiveTicketDTO; now: number; withClock?: boolean }) {
  const timer = ticketTimer(ticket, now);
  if (!timer) return null;
  const severity = waitSeverity(ticket, now);
  const Icon = severity === 'normal' ? Clock : AlertTriangle;
  return (
    <span className={`inline-flex items-center gap-1.5 ${WAIT_STYLE[severity]}`} data-wait={severity}>
      {(withClock || severity !== 'normal') && (
        <Icon className={`w-3.5 h-3.5 shrink-0 ${severity === 'normal' ? 'text-slate-400' : ''}`} aria-hidden="true" />
      )}
      {severity !== 'normal' && <span className="sr-only">Espera longa:</span>}
      {timer.label}
    </span>
  );
}

/** Botão com o nome da etapa destino; desabilitado vira span focável com tooltip do motivo. */
export function MoveButton({
  ticket, direction, onMove, compact = false,
}: { ticket: ActiveTicketDTO; direction: MoveDirection; onMove: (ticket: ActiveTicketDTO, direction: MoveDirection) => void; compact?: boolean }) {
  const check = canMove(ticket, direction);
  const target = targetStep(ticket, direction);
  const targetName = target ? target.name || `Etapa ${target.step}` : null;
  const label = `${DIRECTION_LABELS[direction]} senha ${ticket.ticket_number}`;
  const button = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!check.allowed}
      onClick={() => onMove(ticket, direction)}
      aria-label={check.allowed ? label : `${label} (indisponível: ${check.reason})`}
      title={check.allowed && targetName ? `${DIRECTION_LABELS[direction]} para ${targetName}` : undefined}
      className={`justify-center gap-1 border-slate-200 bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 ${
        compact ? 'min-h-10 max-w-40 px-2.5 lg:min-h-8' : 'min-h-10 w-full sm:min-h-9'
      }`}
    >
      {direction === 'back' && <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span className="truncate">{check.allowed ? targetName : DIRECTION_LABELS[direction]}</span>
      {direction === 'forward' && <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
    </Button>
  );
  if (check.allowed) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={`${compact ? 'inline-flex' : 'flex w-full'} rounded-4xl focus-visible:ring-2 focus-visible:ring-blue-500 outline-none`}>
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent>{check.reason}</TooltipContent>
    </Tooltip>
  );
}

interface Props {
  ticket: ActiveTicketDTO;
  query: string;
  now: number;
  /** Deve ser estável (useCallback) para o memo funcionar. */
  onMove: (ticket: ActiveTicketDTO, direction: MoveDirection) => void;
}

function TicketFlowCardBase({ ticket: t, query, now, onMove }: Props) {
  const st = statusStyle(t.status);
  const StatusIcon = st.icon;
  const accent = t.color && /^#[0-9a-f]{3,8}$/i.test(t.color) ? t.color : '#94a3b8';
  return (
    <li
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm border-l-4 flex flex-col gap-2"
      style={{ borderLeftColor: accent }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-2xl font-black leading-none tracking-tight text-slate-900">
          <Highlight text={t.ticket_number} query={query} />
        </span>
        <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${st.chip}`}>
          <StatusIcon className="w-3 h-3" aria-hidden="true" />
          {statusLabel(t.status)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <span className="text-sm font-semibold text-slate-700 truncate"><Highlight text={t.service_name ?? '—'} query={query} /></span>
        <PriorityBadge ticket={t} size="sm" />
      </div>
      <div className="flex flex-col gap-0.5 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <DoorOpen className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="sr-only">Sala:</span>
          <span className="truncate">{t.room_name ? <Highlight text={t.room_name} query={query} /> : 'Sem sala'}</span>
        </span>
        {t.operator_name && (
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <User className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="sr-only">Operador:</span>
            <span className="truncate"><Highlight text={t.operator_name} query={query} /></span>
          </span>
        )}
        <WaitTime ticket={t} now={now} />
      </div>
      <div className="grid grid-cols-2 gap-2 pt-1">
        <MoveButton ticket={t} direction="back" onMove={onMove} />
        <MoveButton ticket={t} direction="forward" onMove={onMove} />
      </div>
    </li>
  );
}

export const TicketFlowCard = React.memo(TicketFlowCardBase);
