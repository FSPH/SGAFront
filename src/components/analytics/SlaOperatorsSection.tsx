import React from "react";
import { analyticsService } from "@/services/analyticsService";
import type { SlaOperator } from "@/shared/types";
import { formatMinutes, formatNumber } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { AsyncBlock, SourceNotice } from "./AsyncBlock";
import { ChartCard } from "./ChartCard";
import { DataTable, type Column } from "./DataTable";
import { TimingNotice } from "./TimingNotice";
import { useAnalyticsData } from "./useAnalyticsData";
import type { AnalyticsTabProps } from "./tabTypes";

const withLowSample = (low: boolean, text: string) => (
  <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
    {low && <Badge variant="outline">Amostra baixa</Badge>}
    {text}
  </span>
);

const operatorColumns: Column<SlaOperator>[] = [
  // Nome renderizado como texto (React escapa); nunca como HTML.
  { key: "name", header: "Operador", sortValue: (r) => r.name, render: (r) => r.name },
  { key: "service", header: "Atendimento médio", align: "right", sortValue: (r) => r.service.avg, render: (r) => withLowSample(r.service.lowSample, formatMinutes(r.service.avg)) },
  { key: "serviceP90", header: "Atend. P90", align: "right", sortValue: (r) => r.service.p90, render: (r) => formatMinutes(r.service.p90) },
  { key: "serviceCount", header: "Atendimentos", align: "right", sortValue: (r) => r.service.count, render: (r) => formatNumber(r.service.count) },
  { key: "response", header: "Resposta média", align: "right", sortValue: (r) => r.response.avg, render: (r) => withLowSample(r.response.lowSample, formatMinutes(r.response.avg)) },
  { key: "responseP90", header: "Resp. P90", align: "right", sortValue: (r) => r.response.p90, render: (r) => formatMinutes(r.response.p90) },
  { key: "responseCount", header: "Chamadas respondidas", align: "right", sortValue: (r) => r.response.count, render: (r) => formatNumber(r.response.count) },
];

const OPERATOR_FILTER_NOTE = "O filtro de operador não se aplica a este ranking: ele mostra todos os operadores do período.";

/** Ranking de operadores: resposta (chamada até o início) e atendimento (início até o fim, sem pausas). */
export const SlaOperatorsSection: React.FC<AnalyticsTabProps> = ({ params, paramsKey, valid }) => {
  const { data, loading, error, reload } = useAnalyticsData(
    (s) => analyticsService.getSlaOperators(params, s), `sla-operators|${paramsKey}`, valid
  );
  return (
    <ChartCard title="Ranking de operadores" description="Do atendimento médio mais lento para o mais rápido. Resposta = chamada até o início; atendimento = início até o fim, descontadas as pausas">
      <div className="space-y-3">
        <SourceNotice meta={data?.meta} />
        <AsyncBlock loading={loading} error={error} onRetry={reload} empty={!!data && data.operators.length === 0 && data.incompleteTickets === 0}
          emptyText="Nenhum atendimento com eventos completos no período e filtros selecionados." skeletonClassName="h-48">
          <div className="space-y-3">
            <TimingNotice meta={data?.meta} incompleteTickets={data?.incompleteTickets} discarded={data?.discarded} extra={OPERATOR_FILTER_NOTE} />
            <DataTable caption="Tempos de resposta e atendimento por operador" columns={operatorColumns} rows={data?.operators ?? []}
              rowKey={(r) => r.operatorId} pageSize={10} emptyText="Nenhum operador com amostras válidas." />
          </div>
        </AsyncBlock>
      </div>
    </ChartCard>
  );
};
