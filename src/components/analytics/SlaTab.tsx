import React, { useEffect, useState } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, ResponsiveContainer } from "recharts";
import { analyticsService } from "@/services/analyticsService";
import type { SlaGroup, SlaWorstItem } from "@/shared/types";
import { formatDateTime, formatMinutes, formatNumber, formatPercent } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { AsyncBlock, SourceNotice } from "./AsyncBlock";
import { ChartCard } from "./ChartCard";
import { CHART_COLORS, AXIS_PROPS } from "./chartTheme";
import { DataTable, type Column } from "./DataTable";
import { useAnalyticsData } from "./useAnalyticsData";
import type { AnalyticsTabProps } from "./tabTypes";
import { SlaStepsSection } from "./SlaStepsSection";
import { SlaOperatorsSection } from "./SlaOperatorsSection";

const PAGE_SIZE = 10;

const groupColumns = (nameHeader: string): Column<SlaGroup>[] => [
  { key: "name", header: nameHeader, sortValue: (r) => r.name ?? null, render: (r) => r.name ?? "—" },
  { key: "evaluated", header: "Avaliadas", align: "right", sortValue: (r) => r.evaluated ?? null, render: (r) => formatNumber(r.evaluated) },
  { key: "within", header: "Na meta", align: "right", sortValue: (r) => r.within ?? null, render: (r) => formatNumber(r.within) },
  { key: "breached", header: "Fora da meta", align: "right", sortValue: (r) => r.breached ?? null, render: (r) => formatNumber(r.breached) },
  { key: "pct", header: "% na meta", align: "right", sortValue: (r) => r.withinPct ?? null, render: (r) => formatPercent(r.withinPct) },
];

export const SlaTab: React.FC<AnalyticsTabProps> = ({ params, paramsKey, valid }) => {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [paramsKey]);
  const { data, loading, error, reload } = useAnalyticsData(
    (s) => analyticsService.getSla(params, page, PAGE_SIZE, s), `sla|${page}|${paramsKey}`, valid
  );

  const sum = data?.summary;
  const worstColumns: Column<SlaWorstItem>[] = [
    { key: "ticket", header: "Senha", sortValue: (r) => r.ticketNumber, render: (r) => (
      <span className="inline-flex items-center gap-1.5">{r.ticketNumber}{r.isPriority && <Badge variant="outline">Prioritária</Badge>}</span>
    ) },
    { key: "service", header: "Serviço", sortValue: (r) => r.serviceName ?? null, render: (r) => r.serviceName ?? "—" },
    // PII (só tela admin): renderizado como texto puro, nunca como HTML.
    { key: "customer", header: "Cliente", sortValue: (r) => r.customerName ?? null, render: (r) => r.customerName || "—" },
    { key: "createdAt", header: "Emissão", sortValue: (r) => r.createdAt, render: (r) => formatDateTime(r.createdAt, data?.meta.timezone) },
    { key: "wait", header: "Espera", align: "right", sortValue: (r) => r.waitMinutes, render: (r) => formatMinutes(r.waitMinutes) },
    { key: "target", header: "Meta", align: "right", sortValue: (r) => r.targetMinutes, render: (r) => formatMinutes(r.targetMinutes) },
    { key: "excess", header: "Excesso", align: "right", sortValue: (r) => r.excessMinutes, render: (r) => <strong className="text-red-700">+{formatMinutes(r.excessMinutes)}</strong> },
  ];

  const cards: [string, string, string?][] = sum
    ? [
        ["Avaliadas", formatNumber(sum.evaluated), "Senhas chamadas com meta definida"],
        ["Dentro da meta", formatNumber(sum.within)],
        ["Fora da meta", formatNumber(sum.breached)],
        ["% dentro da meta", formatPercent(sum.withinPct), sum.withinPct == null ? "Sem dados: nenhuma senha avaliada" : undefined],
        ["Sem meta definida", formatNumber(sum.withoutTarget), "Fora do cálculo — defina metas na aba Metas"],
        ["Aguardando além da meta", formatNumber(sum.waitingBeyondTarget), "Agora"],
      ]
    : [];

  return (
    <div className="space-y-4">
      <SourceNotice meta={data?.meta} />
      <AsyncBlock loading={loading} error={error} onRetry={reload} empty={!!data && sum?.evaluated === 0 && sum.withoutTarget === 0 && data.worst.total === 0}
        emptyText="Nenhuma senha avaliável no período e filtros selecionados." skeletonClassName="h-96">
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3" data-testid="sla-summary">
            {cards.map(([label, value, hint]) => (
              <div key={label} className="rounded-2xl border border-slate-200/60 bg-white/75 p-3 shadow-sm">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">{label}</p>
                <p className="text-xl font-black text-slate-900 tabular-nums">{value}</p>
                {hint && <p className="text-[11px] text-slate-600">{hint}</p>}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard title="Evolução do SLA (% na meta)">
              <figure aria-label="Gráfico da evolução do percentual dentro da meta" className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={(data?.evolution ?? []).map((e) => ({ ...e, label: e.label ?? e.bucket }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" {...AXIS_PROPS} />
                    <YAxis domain={[0, 100]} {...AXIS_PROPS} />
                    <RTooltip formatter={(v) => formatPercent(Number(v))} />
                    <Line type="monotone" dataKey="withinPct" name="% na meta" stroke={CHART_COLORS[1]} strokeWidth={2} connectNulls={false} dot={{ r: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </figure>
            </ChartCard>
            <ChartCard title="Distribuição da espera relativa à meta" description="Quantidade de senhas por faixa">
              <figure aria-label="Gráfico da distribuição do tempo de espera em relação à meta" className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.distribution ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="bucket" {...AXIS_PROPS} />
                    <YAxis allowDecimals={false} {...AXIS_PROPS} />
                    <RTooltip formatter={(v) => formatNumber(Number(v))} />
                    <Bar dataKey="count" name="Senhas" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </figure>
            </ChartCard>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard title="Por serviço">
              <DataTable caption="SLA por serviço" columns={groupColumns("Serviço")} rows={data?.byService ?? []} rowKey={(r) => r.serviceId ?? r.id ?? r.name ?? "x"} pageSize={8} />
            </ChartCard>
            <ChartCard title="Por unidade">
              <DataTable caption="SLA por unidade" columns={groupColumns("Unidade")} rows={data?.byUnit ?? []} rowKey={(r) => r.unitId ?? r.id ?? r.name ?? "x"} pageSize={8} />
            </ChartCard>
          </div>
          <ChartCard title="Maiores estouros de meta" description="Ordenados pelo maior excesso; clique no cabeçalho para reordenar a página atual">
            <DataTable caption="Senhas com maior estouro de SLA" columns={worstColumns} rows={data?.worst.items ?? []} rowKey={(r) => r.ticketId}
              emptyText="Nenhuma senha fora da meta."
              server={data ? { page: data.worst.page, total: data.worst.total, pageSize: data.worst.pageSize, onPageChange: setPage } : undefined} />
          </ChartCard>
        </div>
      </AsyncBlock>
      <SlaStepsSection params={params} paramsKey={paramsKey} valid={valid} />
      <SlaOperatorsSection params={params} paramsKey={paramsKey} valid={valid} />
    </div>
  );
};
