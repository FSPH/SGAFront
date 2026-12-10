import React from "react";
import { analyticsService } from "@/services/analyticsService";
import { KpiCard } from "./KpiCard";
import { AsyncBlock, SourceNotice } from "./AsyncBlock";
import { useAnalyticsData } from "./useAnalyticsData";
import type { AnalyticsTabProps } from "./tabTypes";

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: "Volume",
    items: [
      ["tickets_emitidos", "Senhas emitidas"], ["count_finished", "Concluídas"], ["count_cancelled", "Canceladas"],
      ["count_absent", "Não compareceram"], ["count_lost", "Perdidas"], ["count_unfit", "Inaptas"],
      ["count_pending", "Pendentes"], ["count_in_service", "Em atendimento"], ["count_other", "Outros status"],
    ],
  },
  {
    title: "Tempo de espera (até a 1ª chamada)",
    items: [
      ["wait_avg", "Espera média"], ["wait_median", "Espera mediana"], ["wait_p90", "Espera P90"],
      ["wait_p95", "Espera P95"], ["wait_max", "Espera máxima"], ["start_wait_avg", "Espera até início"],
    ],
  },
  { title: "Atendimento", items: [["service_avg", "Atendimento médio"], ["service_p90", "Atendimento P90"]] },
  {
    title: "Taxas (sobre senhas encerradas)",
    items: [
      ["finish_rate_closed", "Taxa de conclusão"], ["cancel_rate_closed", "Taxa de cancelamento"],
      ["absent_rate_closed", "Taxa de não comparecimento"], ["lost_rate_closed", "Taxa de perdidas"],
      ["finish_rate_issued", "Conclusão sobre emitidas"],
    ],
  },
  {
    title: "SLA",
    items: [
      ["sla_within_pct", "Dentro da meta"], ["sla_within_count", "Atendidas na meta"],
      ["sla_breached_count", "Fora da meta"],
    ],
  },
  {
    title: "Agora (tempo real)",
    items: [["waiting_now", "Aguardando agora"], ["in_service_now", "Em atendimento agora"], ["waiting_beyond_target", "Aguardando além da meta"]],
  },
  {
    title: "Ainda não coletados",
    items: [["rating_avg", "Avaliação média"], ["return_rate", "Taxa de retorno"], ["operator_utilization", "Utilização de operadores"]],
  },
];

export const OverviewTab: React.FC<AnalyticsTabProps> = ({ params, paramsKey, valid }) => {
  const { data, loading, error, reload } = useAnalyticsData((s) => analyticsService.getKpis(params, s), `kpis|${paramsKey}`, valid);
  const byKey = new Map((data?.kpis ?? []).map((k) => [k.key, k]));

  if (error) return <AsyncBlock loading={false} error={error} onRetry={reload}>{null}</AsyncBlock>;

  return (
    <div className="space-y-4">
      <SourceNotice meta={data?.meta} />
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {GROUPS.map((g) => (
          <section key={g.title} aria-label={g.title} className="print-avoid-break flex flex-col gap-1 rounded-[14px] border border-border bg-card px-[18px] py-4">
            <h3 className="mb-1 text-[13px] font-extrabold uppercase tracking-[0.06em] text-slate-700">{g.title}</h3>
            {g.items.map(([key, label]) => (
              <KpiCard key={key} variant="row" kpi={byKey.get(key)} label={label} loading={loading} />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
};
