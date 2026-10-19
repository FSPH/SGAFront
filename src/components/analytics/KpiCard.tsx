import React from "react";
import { Info, ArrowUp, ArrowDown, Minus, AlertTriangle, RotateCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { formatKpiValue, formatVariation, formatNumber } from "@/lib/format";
import type { Kpi } from "@/shared/types";
import { variationTone, TONE_LABEL } from "./kpiLogic";

interface KpiCardProps {
  /** KPI vindo do /kpis. Ausente enquanto carrega/erro. */
  kpi?: Kpi;
  /** Rótulo usado nos estados sem KPI (loading/erro). */
  label: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  className?: string;
}

const TONE_CLASS = {
  good: "text-emerald-700 bg-emerald-50 border-emerald-200",
  bad: "text-red-700 bg-red-50 border-red-200",
  neutral: "text-slate-600 bg-slate-100 border-slate-200",
} as const;

export const KpiCard: React.FC<KpiCardProps> = ({ kpi, label, loading, error, onRetry, className }) => {
  const title = kpi?.label ?? label;
  const base = cn("bg-white/75 backdrop-blur-md border border-slate-200/60 shadow-sm rounded-2xl", className);

  if (loading) {
    return (
      <Card className={base} aria-busy="true" data-state="loading">
        <CardContent className="p-4 space-y-3">
          <span className="sr-only">Carregando {title}</span>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-3 w-32" />
        </CardContent>
      </Card>
    );
  }

  if (error || !kpi) {
    return (
      <Card className={cn(base, "border-red-200")} data-state="error">
        <CardContent className="p-4 space-y-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">{title}</p>
          <p role="alert" className="flex items-start gap-1.5 text-xs text-red-700">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error || "Indicador não retornado pelo servidor."}
          </p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 rounded">
              <RotateCw className="w-3 h-3" aria-hidden="true" /> Tentar novamente
            </button>
          )}
        </CardContent>
      </Card>
    );
  }

  const unavailable = kpi.status === "indisponivel";
  const noData = kpi.status === "sem_dados";
  const tone = variationTone(kpi.polarity, kpi.variationPct);
  const hasVariation = kpi.status === "ok" && kpi.variationPct != null;
  const VarIcon = !hasVariation || kpi.variationPct === 0 ? Minus : (kpi.variationPct as number) > 0 ? ArrowUp : ArrowDown;
  const descId = `kpi-formula-${kpi.key}`;

  return (
    <Card className={cn(base, unavailable && "bg-slate-50/80 border-dashed")} data-state={kpi.status} data-testid={`kpi-${kpi.key}`}>
      <CardContent className="p-4 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">{kpi.label}</p>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={`Como ${kpi.label} é calculado`}
                aria-describedby={descId}
                className="shrink-0 -m-1.5 p-1.5 rounded-full text-slate-500 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <Info className="w-4 h-4" aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{kpi.formula}</TooltipContent>
          </Tooltip>
          <span id={descId} className="sr-only">Fórmula: {kpi.formula}</span>
        </div>

        {unavailable ? (
          <>
            <p className="text-lg font-black text-slate-500">Indisponível</p>
            <p className="text-xs text-slate-600">{kpi.reason || "Este indicador ainda não é coletado."}</p>
          </>
        ) : noData || kpi.value == null ? (
          <>
            <p className="text-2xl font-black text-slate-400" aria-label="Sem dados">—</p>
            <p className="text-xs text-slate-600">Sem dados{kpi.reason ? `: ${kpi.reason}` : " no período"}</p>
          </>
        ) : (
          <>
            <p className="text-2xl font-black text-slate-900 tabular-nums">{formatKpiValue(kpi.value, kpi.unit)}</p>
            {hasVariation ? (
              <p
                className={cn("inline-flex items-center gap-1 text-xs font-bold border rounded-full px-2 py-0.5", TONE_CLASS[tone])}
                data-tone={tone}
              >
                <VarIcon className="w-3 h-3" aria-hidden="true" />
                <span>{formatVariation(kpi.variationPct, kpi.unit)}</span>
                <span className="sr-only"> vs período anterior ({TONE_LABEL[tone]})</span>
              </p>
            ) : null}
            {kpi.sampleSize != null && (
              <p className="text-[11px] text-slate-500">Amostra: {formatNumber(kpi.sampleSize)}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
