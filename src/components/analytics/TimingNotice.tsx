import React from "react";
import { Info } from "lucide-react";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { AnalyticsMeta } from "@/shared/types";

interface TimingNoticeProps {
  meta?: AnalyticsMeta | null;
  incompleteTickets?: number;
  discarded?: { negative: number; outlier: number };
  /** Nota extra específica da seção (ex.: o filtro de operador não se aplica). */
  extra?: string;
}

/** Notas de método dos tempos por etapa/operador: só tickets com eventos entram (sem backfill). */
export const TimingNotice: React.FC<TimingNoticeProps> = ({ meta, incompleteTickets = 0, discarded, extra }) => {
  const notes: string[] = [
    meta?.eventsSince
      ? `Entram apenas senhas com eventos registrados (desde ${formatDateTime(meta.eventsSince, meta.timezone)}); o histórico anterior não é reconstruído.`
      : "Entram apenas senhas com eventos registrados; o histórico anterior não é reconstruído.",
  ];
  if (incompleteTickets > 0) notes.push(`${formatNumber(incompleteTickets)} senha(s) com dados incompletos (ex.: ainda em atendimento ou evento ausente) foram excluídas.`);
  const dropped = discarded ? discarded.negative + discarded.outlier : 0;
  if (dropped > 0) notes.push(`${formatNumber(dropped)} duração(ões) descartada(s) por serem negativas ou acima de 24 h.`);
  if (extra) notes.push(extra);
  return (
    <div role="note" className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700" data-testid="timing-notice">
      <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">{notes.map((n) => <p key={n}>{n}</p>)}</div>
    </div>
  );
};
