import React, { useEffect, useState } from "react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, ResponsiveContainer,
} from "recharts";
import { analyticsService } from "@/services/analyticsService";
import type { TimeseriesPoint } from "@/shared/types";
import { formatBucketLabel, formatMinutes, formatNumber, formatPercent } from "@/lib/format";
import { AsyncBlock, SourceNotice } from "./AsyncBlock";
import { ChartCard } from "./ChartCard";
import { CHART_COLORS, AXIS_PROPS } from "./chartTheme";
import { DataTable, type Column } from "./DataTable";
import { useAnalyticsData } from "./useAnalyticsData";
import type { AnalyticsTabProps } from "./tabTypes";

type Gran = "day" | "week" | "month";
const GRAN_LABEL: Record<Gran, string> = { day: "Dia", week: "Semana", month: "Mês" };

const minutesTick = (v: number) => formatNumber(v, 0);

export const PerformanceTab: React.FC<AnalyticsTabProps> = ({ params, paramsKey, valid, onExportExtra }) => {
  const [gran, setGran] = useState<Gran>("day");
  useEffect(() => { onExportExtra?.({ granularity: gran }); }, [gran, onExportExtra]);
  const { data, loading, error, reload } = useAnalyticsData(
    (s) => analyticsService.getTimeseries(params, gran, s), `ts|${gran}|${paramsKey}`, valid
  );

  const points = data?.points ?? [];
  const prev = data?.previousPoints;
  const chartData = points.map((p, i) => ({ ...p, label: formatBucketLabel(p.label), prevWaitAvg: prev?.[i]?.waitAvg ?? null, prevIssued: prev?.[i]?.issued ?? null }));
  const hasAny = points.some((p) => p.issued > 0);

  const columns: Column<TimeseriesPoint>[] = [
    { key: "label", header: "Período", sortValue: (r) => r.bucket, render: (r) => formatBucketLabel(r.label) },
    { key: "issued", header: "Emitidas", align: "right", sortValue: (r) => r.issued, render: (r) => formatNumber(r.issued) },
    { key: "finished", header: "Concluídas", align: "right", sortValue: (r) => r.finished, render: (r) => formatNumber(r.finished) },
    { key: "absent", header: "Não comp.", align: "right", sortValue: (r) => r.absent, render: (r) => formatNumber(r.absent) },
    { key: "cancelled", header: "Canceladas", align: "right", sortValue: (r) => r.cancelled, render: (r) => formatNumber(r.cancelled) },
    { key: "waitAvg", header: "Espera média", align: "right", sortValue: (r) => r.waitAvg, render: (r) => formatMinutes(r.waitAvg) },
    { key: "waitP90", header: "Espera P90", align: "right", sortValue: (r) => r.waitP90, render: (r) => formatMinutes(r.waitP90) },
    { key: "serviceAvg", header: "Atend. médio", align: "right", sortValue: (r) => r.serviceAvg, render: (r) => formatMinutes(r.serviceAvg) },
    { key: "sla", header: "% na meta", align: "right", sortValue: (r) => r.slaWithinPct, render: (r) => formatPercent(r.slaWithinPct) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 no-print">
        <label htmlFor="perf-gran" className="text-[11px] font-black uppercase tracking-wider text-slate-600">Agrupar por</label>
        <select id="perf-gran" value={gran} onChange={(e) => setGran(e.target.value as Gran)}
          className="min-h-[44px] sm:min-h-[36px] text-sm bg-white border border-slate-300 rounded-lg px-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
          {(Object.keys(GRAN_LABEL) as Gran[]).map((g) => <option key={g} value={g}>{GRAN_LABEL[g]}</option>)}
        </select>
      </div>
      <SourceNotice meta={data?.meta} />
      <AsyncBlock loading={loading} error={error} onRetry={reload} empty={!!data && !hasAny}
        emptyText="Nenhuma senha emitida no período e filtros selecionados." skeletonClassName="h-96">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <ChartCard title="Volume" description="Senhas emitidas x concluídas por período">
            <figure aria-label="Gráfico de volume de senhas emitidas e concluídas" className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" {...AXIS_PROPS} />
                  <YAxis allowDecimals={false} {...AXIS_PROPS} />
                  <RTooltip formatter={(v) => formatNumber(Number(v))} />
                  <Legend />
                  <Bar dataKey="issued" name="Emitidas" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="finished" name="Concluídas" fill={CHART_COLORS[1]} radius={[4, 4, 0, 0]} />
                  {prev && <Bar dataKey="prevIssued" name="Emitidas (anterior)" fill={CHART_COLORS[0]} fillOpacity={0.35} radius={[4, 4, 0, 0]} />}
                </BarChart>
              </ResponsiveContainer>
            </figure>
          </ChartCard>
          <ChartCard title="Tempo de espera (min)" description="Lacunas indicam períodos sem amostra (não são zero)">
            <figure aria-label="Gráfico de tempo de espera média, mediana e P90" className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" {...AXIS_PROPS} />
                  <YAxis tickFormatter={minutesTick} {...AXIS_PROPS} />
                  <RTooltip formatter={(v) => formatMinutes(Number(v))} />
                  <Legend />
                  <Line type="monotone" dataKey="waitAvg" name="Média" stroke={CHART_COLORS[0]} strokeWidth={2} connectNulls={false} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="waitMedian" name="Mediana" stroke={CHART_COLORS[1]} strokeWidth={2} strokeDasharray="6 3" connectNulls={false} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="waitP90" name="P90" stroke={CHART_COLORS[4]} strokeWidth={2} strokeDasharray="2 3" connectNulls={false} dot={{ r: 2 }} />
                  {prev && <Line type="monotone" dataKey="prevWaitAvg" name="Média (anterior)" stroke={CHART_COLORS[0]} strokeOpacity={0.4} strokeWidth={2} connectNulls={false} dot={false} />}
                </LineChart>
              </ResponsiveContainer>
            </figure>
          </ChartCard>
          <ChartCard title="Atendimento médio (min)">
            <figure aria-label="Gráfico de tempo médio de atendimento" className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" {...AXIS_PROPS} />
                  <YAxis tickFormatter={minutesTick} {...AXIS_PROPS} />
                  <RTooltip formatter={(v) => formatMinutes(Number(v))} />
                  <Line type="monotone" dataKey="serviceAvg" name="Atendimento médio" stroke={CHART_COLORS[2]} strokeWidth={2} connectNulls={false} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </figure>
          </ChartCard>
          <ChartCard title="Atendimento dentro da meta (%)">
            <figure aria-label="Gráfico de percentual de atendimentos dentro da meta de SLA" className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" {...AXIS_PROPS} />
                  <YAxis domain={[0, 100]} {...AXIS_PROPS} />
                  <RTooltip formatter={(v) => formatPercent(Number(v))} />
                  <Line type="monotone" dataKey="slaWithinPct" name="% na meta" stroke={CHART_COLORS[1]} strokeWidth={2} connectNulls={false} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </figure>
          </ChartCard>
        </div>
        <div className="mt-4">
          <ChartCard title="Detalhamento por período">
            <DataTable caption="Desempenho por período" columns={columns} rows={points} rowKey={(r) => r.bucket} pageSize={10} />
          </ChartCard>
        </div>
      </AsyncBlock>
    </div>
  );
};
