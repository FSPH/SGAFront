import React from "react";
import { AlertTriangle, Inbox, RotateCw, Info } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import type { AnalyticsMeta } from "@/shared/types";

interface AsyncBlockProps {
  loading: boolean;
  error: string | null;
  /** true quando a resposta chegou mas não há nada a mostrar. */
  empty?: boolean;
  emptyText?: string;
  onRetry?: () => void;
  skeletonClassName?: string;
  children: React.ReactNode;
}

/** Estados distintos: carregando, erro (com retry), vazio (amigável) e conteúdo. */
export const AsyncBlock: React.FC<AsyncBlockProps> = ({
  loading, error, empty, emptyText = "Nenhum dado para os filtros selecionados.", onRetry, skeletonClassName = "h-64", children,
}) => {
  if (loading) {
    return (
      <div aria-busy="true" className="space-y-2">
        <span className="sr-only">Carregando…</span>
        <Skeleton className={`w-full rounded-xl ${skeletonClassName}`} />
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 font-bold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 rounded">
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" /> Tentar novamente
          </button>
        )}
      </div>
    );
  }
  if (empty) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-600">
        <Inbox className="w-6 h-6 text-slate-400" aria-hidden="true" />
        <p>{emptyText}</p>
      </div>
    );
  }
  return <>{children}</>;
};

/** Aviso quando os números NÃO vêm 100% dos eventos (histórico anterior à instrumentação). */
export const SourceNotice: React.FC<{ meta?: AnalyticsMeta | null }> = ({ meta }) => {
  if (!meta) return null;
  const notes: string[] = [];
  if (meta.source !== "events") {
    notes.push(
      meta.source === "tickets"
        ? "Dados calculados a partir dos registros das senhas (sem histórico de eventos). Tempos de espera podem ser aproximados, pois recalls e etapas sobrescrevem horários."
        : "Parte do período é anterior ao registro de eventos: esses dados usam os registros das senhas e podem ser aproximados."
    );
    if (meta.eventsSince) notes.push(`Eventos disponíveis desde ${formatDateTime(meta.eventsSince, meta.timezone)}.`);
  }
  if (meta.excludedMultiStep) notes.push(`${meta.excludedMultiStep} senha(s) de fluxo com várias etapas e sem eventos foram excluídas de espera/SLA.`);
  const discarded = meta.discarded ? meta.discarded.negative + meta.discarded.nullValues : 0;
  if (discarded > 0) notes.push(`${discarded} duração(ões) inválida(s) (nula ou negativa) foram descartadas.`);
  if (meta.truncated) notes.push("O período tem mais registros que o limite de processamento: os indicadores refletem apenas uma parte dos dados. Reduza o período ou aplique filtros.");
  if (notes.length === 0) return null;
  return (
    <div role="note" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900" data-testid="source-notice">
      <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">{notes.map((n) => <p key={n}>{n}</p>)}</div>
    </div>
  );
};
