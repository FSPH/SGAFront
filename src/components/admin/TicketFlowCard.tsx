import React from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Clock, GripVertical } from 'lucide-react';
import type { ActiveTicketDTO, MoveDirection } from '@/services/adminService';
import { PriorityBadge } from '@/components/PriorityBadge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { STATUS_DOT, WAIT_STYLE } from './ticketFlowStyles';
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
      className={`justify-center gap-1 rounded-full text-[12.5px] font-bold ${
        direction === 'forward' ? 'border-primary bg-accent text-secondary-foreground hover:bg-accent/70' : 'border-input bg-white text-foreground hover:bg-muted'
      } ${compact ? 'min-h-10 max-w-40 px-2.5 lg:min-h-8' : 'min-h-10 flex-1 sm:min-h-8'}`}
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
        <span tabIndex={0} className={`${compact ? 'inline-flex' : 'flex flex-1'} rounded-4xl focus-visible:ring-2 focus-visible:ring-blue-500 outline-none`}>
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
  dragging?: boolean;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

function TicketFlowCardBase({ ticket: t, query, now, onMove, dragging = false, onDragStart, onDragEnd }: Props) {
  const dot = STATUS_DOT[t.status] ?? STATUS_DOT.waiting;
  const timer = ticketTimer(t, now);
  const severity = waitSeverity(t, now);
  const long = severity !== 'normal';
  return (
    <li
      draggable={!!onDragStart}
      onDragStart={(e) => { try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(t.id)); } catch { /* jsdom */ } onDragStart?.(); }}
      onDragEnd={onDragEnd}
      aria-label={`Senha ${t.ticket_number}. Arraste para outra etapa.`}
      className={`flex flex-col gap-2 rounded-xl border bg-white p-3 shadow-sm select-none ${onDragStart ? 'cursor-grab' : ''} ${dragging ? 'border-blue-300 opacity-45' : 'border-border'}`}
    >
      <div className="flex items-center gap-2">
        <GripVertical className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <strong className="text-base"><Highlight text={t.ticket_number} query={query} /></strong>
        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${dot.chip}`}>{statusLabel(t.status)}</span>
        {timer && <span data-wait={severity} className="ml-auto text-xs font-bold text-muted-foreground">{timer.label}</span>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="truncate text-sm font-bold"><Highlight text={t.service_name ?? '—'} query={query} /></span>
        <PriorityBadge ticket={t} size="sm" />
      </div>
      {long && (
        <span className="self-start rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">
          <span className="sr-only">Espera longa:</span>Espera longa{timer ? `: ${timer.label.replace(/^[^0-9]*/, '')}` : ''}
        </span>
      )}
      <span className="text-[12.5px] text-slate-700">
        <span className="sr-only">Sala:</span>Sala: {t.room_name ? <Highlight text={t.room_name} query={query} /> : '–'}
        {' · '}<span className="sr-only">Operador:</span>Operador: {t.operator_name ? <Highlight text={t.operator_name} query={query} /> : '–'}
      </span>
      <div className="flex gap-1.5">
        <MoveButton ticket={t} direction="back" onMove={onMove} />
        <MoveButton ticket={t} direction="forward" onMove={onMove} />
      </div>
    </li>
  );
}

export const TicketFlowCard = React.memo(TicketFlowCardBase);
