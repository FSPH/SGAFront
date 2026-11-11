import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { TicketSummaryDTO } from '@/shared/types';
import { ESTIMATED_TOOLTIP, summaryBadges } from './ticketHistoryLogic';

const BADGE = 'inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide border whitespace-nowrap';

/** Selo "estimado" (senha legada) com tooltip acessível por foco/hover. */
export const EstimatedBadge: React.FC = () => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={`Estimado: ${ESTIMATED_TOOLTIP}`}
        className={`${BADGE} bg-slate-100 text-slate-700 border-slate-300 cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500`}
      >
        estimado
      </button>
    </TooltipTrigger>
    <TooltipContent>{ESTIMATED_TOOLTIP}</TooltipContent>
  </Tooltip>
);

export const PartialBadge: React.FC = () => (
  <span className={`${BADGE} bg-amber-50 text-amber-800 border-amber-300`}>dados parciais</span>
);

/** Selos do resumo (estimado / dados parciais) a partir de ticket.summary. */
export const SummaryBadges: React.FC<{ summary: TicketSummaryDTO | null | undefined }> = ({ summary }) => {
  const { estimated, partial } = summaryBadges(summary);
  if (!estimated && !partial) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {estimated && <EstimatedBadge />}
      {partial && <PartialBadge />}
    </span>
  );
};
