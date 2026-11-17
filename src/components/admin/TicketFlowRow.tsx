import React from 'react';
import type { ActiveTicketDTO, MoveDirection } from '@/services/adminService';
import { PriorityBadge } from '@/components/PriorityBadge';
import { TableCell, TableRow } from '@/components/ui/table';
import { Highlight, MoveButton, WaitTime } from './TicketFlowCard';
import { statusStyle } from './ticketFlowStyles';
import { statusLabel } from './ticketFlowLogic';

interface Props {
  ticket: ActiveTicketDTO;
  query: string;
  now: number;
  /** Deve ser estável (useCallback) para o memo funcionar. */
  onMove: (ticket: ActiveTicketDTO, direction: MoveDirection) => void;
  /** Mostra o nome do fluxo junto da etapa (unidades com mais de um fluxo). */
  showFlow?: boolean;
}

/**
 * Linha compacta da visualização em lista. Colunas secundárias somem em telas estreitas:
 * Etapa (md+), Sala/Operador (lg+); o serviço aparece sob o número da senha até sm.
 */
function TicketFlowRowBase({ ticket: t, query, now, onMove, showFlow = false }: Props) {
  const st = statusStyle(t.status);
  const StatusIcon = st.icon;
  const accent = t.color && /^#[0-9a-f]{3,8}$/i.test(t.color) ? t.color : '#94a3b8';
  const stage = t.current_step != null ? `${t.current_step}${t.current_step_name ? ` · ${t.current_step_name}` : ''}` : 'Sem etapa';
  return (
    <TableRow className="text-sm">
      <TableCell className="py-2" style={{ boxShadow: `inset 4px 0 0 ${accent}` }}>
        <div className="flex flex-col">
          <span className="text-base font-black tracking-tight text-slate-900"><Highlight text={t.ticket_number} query={query} /></span>
          <span className="text-xs text-slate-600 sm:hidden max-w-32 truncate"><Highlight text={t.service_name ?? '—'} query={query} /></span>
        </div>
      </TableCell>
      <TableCell className="py-2 hidden sm:table-cell max-w-48 truncate">
        <span className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-slate-700">
          <span className="truncate"><Highlight text={t.service_name ?? '—'} query={query} /></span>
          <PriorityBadge ticket={t} size="sm" />
        </span>
      </TableCell>
      <TableCell className="py-2">
        <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${st.chip}`}>
          <StatusIcon className="w-3 h-3" aria-hidden="true" />
          {statusLabel(t.status)}
        </span>
      </TableCell>
      <TableCell className="py-2 hidden md:table-cell text-slate-700 max-w-48">
        <div className="truncate">{stage}</div>
        {showFlow && t.workflow_name && <div className="truncate text-xs text-slate-500">{t.workflow_name}</div>}
      </TableCell>
      <TableCell className="py-2 text-xs"><WaitTime ticket={t} now={now} /></TableCell>
      <TableCell className="py-2 hidden lg:table-cell text-xs text-slate-600 max-w-44">
        <div className="truncate">
          <span className="sr-only">Sala:</span>
          {t.room_name ? <Highlight text={t.room_name} query={query} /> : 'Sem sala'}
        </div>
        {t.operator_name && (
          <div className="truncate">
            <span className="sr-only">Operador:</span>
            <Highlight text={t.operator_name} query={query} />
          </div>
        )}
      </TableCell>
      <TableCell className="py-2">
        <div className="flex items-center justify-end gap-1.5">
          <MoveButton ticket={t} direction="back" onMove={onMove} compact />
          <MoveButton ticket={t} direction="forward" onMove={onMove} compact />
        </div>
      </TableCell>
    </TableRow>
  );
}

export const TicketFlowRow = React.memo(TicketFlowRowBase);
