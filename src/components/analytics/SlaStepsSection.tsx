import React from "react";
import { analyticsService } from "@/services/analyticsService";
import type { SlaStep } from "@/shared/types";
import { formatMinutes, formatNumber } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { AsyncBlock, SourceNotice } from "./AsyncBlock";
import { ChartCard } from "./ChartCard";
import { DataTable, type Column } from "./DataTable";
import { TimingNotice } from "./TimingNotice";
import { useAnalyticsData } from "./useAnalyticsData";
import type { AnalyticsTabProps } from "./tabTypes";

const stepColumns: Column<SlaStep>[] = [
  { key: "workflow", header: "Fluxo", sortValue: (r) => r.workflowName, render: (r) => r.workflowName },
  { key: "step", header: "Etapa", sortValue: (r) => r.stepOrder, render: (r) => (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {r.stepOrder}. {r.stepName}
      {r.slowest && <Badge variant="destructive">Mais lenta</Badge>}
      {r.lowSample && <Badge variant="outline">Amostra baixa</Badge>}
    </span>
  ) },
  { key: "samples", header: "Amostras", align: "right", sortValue: (r) => r.samples, render: (r) => formatNumber(r.samples) },
  { key: "avg", header: "Espera média", align: "right", sortValue: (r) => r.avg, render: (r) => formatMinutes(r.avg) },
  { key: "median", header: "Mediana", align: "right", sortValue: (r) => r.median, render: (r) => formatMinutes(r.median) },
  { key: "p90", header: "P90", align: "right", sortValue: (r) => r.p90, render: (r) => formatMinutes(r.p90) },
];

/** Espera por etapa do fluxo (entrada na fila da etapa até a 1ª chamada). */
export const SlaStepsSection: React.FC<AnalyticsTabProps> = ({ params, paramsKey, valid }) => {
  const { data, loading, error, reload } = useAnalyticsData(
    (s) => analyticsService.getSlaSteps(params, s), `sla-steps|${paramsKey}`, valid
  );
  return (
    <ChartCard title="Espera por etapa" description="Tempo entre a entrada da senha na etapa e a 1ª chamada nela (rechamadas não contam)">
      <div className="space-y-3">
        <SourceNotice meta={data?.meta} />
        <AsyncBlock loading={loading} error={error} onRetry={reload} empty={!!data && data.steps.length === 0 && data.incompleteTickets === 0}
          emptyText="Nenhuma senha com eventos completos no período e filtros selecionados." skeletonClassName="h-48">
          <div className="space-y-3">
            <TimingNotice meta={data?.meta} incompleteTickets={data?.incompleteTickets} discarded={data?.discarded} />
            <DataTable caption="Espera por etapa do fluxo" columns={stepColumns} rows={data?.steps ?? []}
              rowKey={(r) => `${r.workflowId ?? "-"}:${r.stepOrder}`} pageSize={10} emptyText="Nenhuma etapa com amostras válidas." />
          </div>
        </AsyncBlock>
      </div>
    </ChartCard>
  );
};
