import React, { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, ResponsiveContainer } from "recharts";
import { analyticsService } from "@/services/analyticsService";
import { WEEKDAYS_SHORT, formatHour, formatNumber } from "@/lib/format";
import { AsyncBlock, SourceNotice } from "./AsyncBlock";
import { ChartCard } from "./ChartCard";
import { CHART_COLORS, AXIS_PROPS } from "./chartTheme";
import { DataTable, type Column } from "./DataTable";
import { Heatmap } from "./Heatmap";
import { useAnalyticsData } from "./useAnalyticsData";
import type { AnalyticsTabProps } from "./tabTypes";

type Metric = "issued" | "called" | "finished";
const METRIC_LABEL: Record<Metric, string> = { issued: "Emitidas", called: "Chamadas", finished: "Concluídas" };
const METRIC_NOUN: Record<Metric, string> = { issued: "senhas emitidas", called: "chamadas", finished: "atendimentos concluídos" };

interface DowRow { dow: number; total: number; avg: number | null }

export const DemandTab: React.FC<AnalyticsTabProps> = ({ params, paramsKey, valid, onExportExtra }) => {
  const [metric, setMetric] = useState<Metric>("issued");
  useEffect(() => { onExportExtra?.({ metric }); }, [metric, onExportExtra]);
  const { data, loading, error, reload } = useAnalyticsData(
    (s) => analyticsService.getDemand(params, metric, s), `demand|${metric}|${paramsKey}`, valid
  );

  const byHour = (data?.totalsByHour ?? []).map((count, hour) => ({ label: formatHour(hour), count }));
  const dowRows: DowRow[] = (data?.totalsByDow ?? []).map((total, dow) => ({ dow, total, avg: data?.avgByDow?.[dow] ?? null }));
  const columns: Column<DowRow>[] = [
    { key: "dow", header: "Dia da semana", sortValue: (r) => r.dow, render: (r) => WEEKDAYS_SHORT[r.dow] },
    { key: "total", header: "Total no período", align: "right", sortValue: (r) => r.total, render: (r) => formatNumber(r.total) },
    { key: "avg", header: "Média por dia", align: "right", sortValue: (r) => r.avg, render: (r) => formatNumber(r.avg, 1) },
  ];
  const peak = data?.peak;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 no-print">
        <label htmlFor="demand-metric" className="text-[11px] font-black uppercase tracking-wider text-slate-600">Métrica</label>
        <select id="demand-metric" value={metric} onChange={(e) => setMetric(e.target.value as Metric)}
          className="min-h-[44px] sm:min-h-[36px] text-sm bg-white border border-slate-300 rounded-lg px-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
          {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => <option key={m} value={m}>{METRIC_LABEL[m]}</option>)}
        </select>
      </div>
      <SourceNotice meta={data?.meta} />
      <AsyncBlock loading={loading} error={error} onRetry={reload} empty={!!data && data.max === 0}
        emptyText="Nenhum movimento no período e filtros selecionados." skeletonClassName="h-96">
        <div className="space-y-4">
          {peak && (
            <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900" data-testid="demand-peak">
              Pico: <strong>{WEEKDAYS_SHORT[peak.dow]} às {formatHour(peak.hour)}</strong> com {formatNumber(peak.count)} {METRIC_NOUN[metric]} no período.
            </p>
          )}
          <ChartCard title={`Mapa de calor — ${METRIC_LABEL[metric]}`} description="Dia da semana x hora do dia (fuso do relatório)">
            <Heatmap cells={data?.cells ?? []} max={data?.max ?? 0} metricLabel={METRIC_NOUN[metric]} />
          </ChartCard>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <ChartCard title="Total por hora">
              <figure aria-label={`Gráfico de ${METRIC_NOUN[metric]} por hora`} className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byHour}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" interval={1} {...AXIS_PROPS} />
                    <YAxis allowDecimals={false} {...AXIS_PROPS} />
                    <RTooltip formatter={(v) => formatNumber(Number(v))} />
                    <Bar dataKey="count" name={METRIC_LABEL[metric]} fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </figure>
            </ChartCard>
            <ChartCard title="Chegadas x atendidas por hora" description="Senhas emitidas versus concluídas em cada hora">
              <figure aria-label="Gráfico comparando senhas emitidas e concluídas por hora" className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(data?.arrivalsVsServed ?? []).map((a) => ({ ...a, label: formatHour(a.hour) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" interval={1} {...AXIS_PROPS} />
                    <YAxis allowDecimals={false} {...AXIS_PROPS} />
                    <RTooltip formatter={(v) => formatNumber(Number(v))} />
                    <Legend />
                    <Bar dataKey="issued" name="Emitidas" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="finished" name="Concluídas" fill={CHART_COLORS[1]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </figure>
            </ChartCard>
          </div>
          <ChartCard title="Por dia da semana">
            <DataTable caption="Demanda por dia da semana" columns={columns} rows={dowRows} rowKey={(r) => r.dow} pageSize={7} />
          </ChartCard>
        </div>
      </AsyncBlock>
    </div>
  );
};
