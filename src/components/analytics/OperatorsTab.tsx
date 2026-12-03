import React, { useMemo, useState } from "react";
import { analyticsService } from "@/services/analyticsService";
import type { SlaOperator } from "@/shared/types";
import { formatMinutes, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AsyncBlock, SourceNotice } from "./AsyncBlock";
import { StatCard } from "@/components/ui/stat-card";
import { TimingNotice } from "./TimingNotice";
import { useAnalyticsData } from "./useAnalyticsData";
import type { AnalyticsTabProps } from "./tabTypes";
import { OPERATOR_SORTS, initialsOf, operatorTotals, sortOperators, type OperatorSort } from "./operatorsLogic";
import { Button } from "@/components/ui/button";

const OPERATOR_FILTER_NOTE = "O filtro de operador não se aplica a este ranking: ele mostra todos os operadores do período.";
const COLS = "grid grid-cols-[minmax(0,1.5fr)_repeat(8,minmax(0,0.8fr))] gap-x-2";
const head = "text-[11px] font-extrabold leading-tight tracking-[0.03em] text-slate-500";
const groupHead = "col-span-3 border-b-2 border-blue-200 pb-1 text-primary";

/** Aba "Operadores": indicadores, desempenho por operador (atendimento e resposta) e detalhe do operador escolhido. */
export const OperatorsTab: React.FC<AnalyticsTabProps> = ({ params, paramsKey, valid }) => {
  const { data, loading, error, reload } = useAnalyticsData(
    (s) => analyticsService.getSlaOperators(params, s), `sla-operators|${paramsKey}`, valid
  );
  const [sort, setSort] = useState<OperatorSort>("count");
  const [picked, setPicked] = useState<number | null>(null);
  const rows = useMemo(() => sortOperators(data?.operators ?? [], sort), [data, sort]);
  const totals = useMemo(() => operatorTotals(data?.operators ?? []), [data]);
  const sel: SlaOperator | undefined = rows.find((o) => o.operatorId === picked) ?? rows[0];

  const exportCsv = () => {
    const header = ["Operador", "Atendimentos", "Atendimento médio (min)", "Atendimento P90 (min)", "Resposta média (min)", "Resposta P90 (min)", "Chamadas", "Ausentes", "Cancelados"];
    const num = (n: number | null | undefined) => (n == null ? "" : String(Math.round(n * 10) / 10));
    const lines = rows.map((o) => [o.name, o.service.count, num(o.service.avg), num(o.service.p90), num(o.response.avg), num(o.response.p90), o.calls ?? "", o.absent ?? "", o.cancelled ?? ""]);
    // Aspas duplas escapadas e prefixo anti fórmula (planilha): nome de operador vem de fora.
    const cell = (v: unknown) => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
    const csv = [header, ...lines].map((l) => l.map(cell).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "analytics-operadores.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3.5">
      <SourceNotice meta={data?.meta} />
      <AsyncBlock loading={loading} error={error} onRetry={reload}
        empty={!!data && data.operators.length === 0 && data.incompleteTickets === 0}
        emptyText="Nenhum atendimento com eventos completos no período e filtros selecionados." skeletonClassName="h-64">
        <div className="space-y-3.5">
          <TimingNotice meta={data?.meta} incompleteTickets={data?.incompleteTickets} discarded={data?.discarded} extra={OPERATOR_FILTER_NOTE} />

          <section aria-label="Resumo dos operadores" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard label="Operadores no período" value={totals.operators} note={`${totals.withSample} com amostra suficiente`} />
            <StatCard label="Atendimentos por operador" value={formatNumber(totals.avgPerOperator)} note="média no período" />
            <StatCard label="Atendimento médio" value={formatMinutes(totals.serviceAvg)} note={`P90: ${formatMinutes(totals.serviceP90)}`} />
            <StatCard label="Resposta média" value={formatMinutes(totals.responseAvg)} note="da chamada ao início" />
          </section>

          <div className="flex flex-col items-start gap-3.5 lg:flex-row">
            <section aria-label="Desempenho por operador" className="flex w-full min-w-0 flex-1 flex-col gap-1.5 overflow-x-auto rounded-[14px] border border-border bg-card px-[18px] py-4">
              <div className="mb-1 flex flex-wrap items-center gap-2.5">
                <div className="mr-auto flex flex-col gap-0.5">
                  <h3 className="text-[15px] font-extrabold">Desempenho por operador</h3>
                  <span className="text-[12.5px] text-muted-foreground">Resposta = chamada até o início. Atendimento = início até o fim, sem pausas.</span>
                </div>
                <label className="flex items-center gap-2 text-[12.5px] font-bold text-muted-foreground">
                  Ordenar por
                  <select value={sort} onChange={(e) => setSort(e.target.value as OperatorSort)} className="h-[34px] rounded-full border border-input bg-white px-2.5 text-[12.5px] font-bold text-foreground">
                    {OPERATOR_SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </label>
                <Button type="button" variant="outline" className="h-[34px] rounded-full text-[12.5px] font-bold" onClick={exportCsv} disabled={rows.length === 0}>Exportar CSV</Button>
              </div>

              <div className="min-w-[760px]">
                <div className={cn(COLS, "gap-y-1 px-1 py-1.5", head)}>
                  <span className="row-span-2 self-end">OPERADOR</span>
                  <span className={groupHead}>ATENDIMENTO</span>
                  <span className={cn(groupHead, "col-span-2")}>RESPOSTA</span>
                  <span className="row-span-2 self-end">CHAMADAS</span>
                  <span className="row-span-2 self-end">AUSENTES</span>
                  <span className="row-span-2 self-end text-[10.5px]">CANCELADOS</span>
                  <span>QTD.</span><span>MÉDIO</span><span>P90</span><span>MÉDIA</span><span>P90</span>
                </div>
                {rows.map((o) => {
                  const on = o.operatorId === sel?.operatorId;
                  return (
                    <button key={o.operatorId} type="button" aria-pressed={on} onClick={() => setPicked(o.operatorId)}
                      className={cn(COLS, "w-full items-center rounded-lg border-t border-slate-100 px-1 py-[9px] text-left text-[13px]", on ? "bg-accent/50" : "hover:bg-muted/60")}>
                      <span className="flex min-w-0 items-center gap-2">
                        <span aria-hidden="true" className="flex size-[30px] flex-none items-center justify-center rounded-full bg-accent text-[11px] font-extrabold text-secondary-foreground">{initialsOf(o.name)}</span>
                        <span className="flex min-w-0 flex-col">
                          <strong className="truncate text-[13.5px]">{o.name}</strong>
                          {(o.service.lowSample || o.response.lowSample) && <span className="text-[10.5px] font-extrabold text-amber-800">Amostra baixa</span>}
                        </span>
                      </span>
                      <strong className="text-[15px] text-secondary-foreground">{formatNumber(o.service.count)}</strong>
                      <span>{formatMinutes(o.service.avg)}</span><span>{formatMinutes(o.service.p90)}</span>
                      <span>{formatMinutes(o.response.avg)}</span><span>{formatMinutes(o.response.p90)}</span>
                      <span>{o.calls == null ? "—" : formatNumber(o.calls)}</span>
                      <span>{o.absent ?? "—"}</span>
                      <span>{o.cancelled ?? "—"}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {sel && (
              <aside aria-label="Detalhe do operador" className="flex w-full flex-none flex-col gap-3 rounded-[14px] border border-border bg-card p-[18px] lg:w-[270px]">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="flex size-[42px] items-center justify-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">{initialsOf(sel.name)}</span>
                  <span className="flex flex-col">
                    <strong className="text-base">{sel.name}</strong>
                    <span className="text-[12.5px] text-muted-foreground">{formatNumber(sel.service.count)} atendimentos no período</span>
                  </span>
                </div>
                <Section title="Por serviço" items={sel.byService} />
                <Section title="Por sala" items={sel.byRoom} />
                <span className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500">PAUSAS</span>
                <div className="flex justify-between text-[13px]"><span>Pausas no período</span><strong>{sel.pauses ?? "—"}</strong></div>
                <div className="flex justify-between text-[13px]"><span>Tempo total em pausa</span><strong>{sel.pausedMinutes == null ? "—" : formatPaused(sel.pausedMinutes)}</strong></div>
              </aside>
            )}
          </div>
        </div>
      </AsyncBlock>
    </div>
  );
};

function formatPaused(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

const Section: React.FC<{ title: string; items?: { id: number; name: string; count: number }[] }> = ({ title, items }) => (
  <>
    <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">{title}</span>
    {(items ?? []).length === 0 && <span className="border-t border-slate-100 py-1 text-[13px] text-muted-foreground">Sem registros.</span>}
    {(items ?? []).map((x) => (
      <div key={x.id} className="flex justify-between border-t border-slate-100 py-1 text-[13px]"><span>{x.name}</span><strong>{formatNumber(x.count)}</strong></div>
    ))}
  </>
);
