import { useEffect, useState } from "react";
import { Section } from "@/components/ui/section";
import { liveService, type RoomReport, type RoomReportPeriod } from "@/services/liveService";
import { periodCaption } from "./periodCaption";
import { DEFAULT_CUSTOM, customQuery } from "./customPeriod";
import { cn } from "@/lib/utils";

const REFRESH_MS = 30_000;
const PERIODS: { id: RoomReportPeriod; label: string }[] = [
  { id: "today", label: "Hoje" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
  { id: "custom", label: "Personalizado" },
];
const pillInput = "border-none bg-transparent";
const min = (n: number | null) => (n === null ? "–" : `${n} min`);
/** Tabela "Atendimentos realizados por sala" do Painel, com período (Hoje, Semana, Mês ou personalizado). */
export function AtendimentosPorSala({ unitId, serviceId }: { unitId?: number; serviceId?: number }) {
  const today = isoDay(new Date());
  const [period, setPeriod] = useState<RoomReportPeriod>("today");
  const [custom, setCustom] = useState(DEFAULT_CUSTOM);
  const [applied, setApplied] = useState<{ from: string; to: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [report, setReport] = useState<RoomReport | null>(null);
  const [failed, setFailed] = useState(false);

  // No personalizado só consulta depois de "Aplicar" (igual ao Histórico).
  const customPending = period === "custom" && !applied;
  const from = applied?.from;
  const to = applied?.to;
  const apply = () => {
    const next = customQuery(custom);
    setInvalid(!next);
    if (next) setApplied(next);
  };

  useEffect(() => {
    if (customPending) return;
    let cancelled = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const next = await liveService.rooms({ period, unitId, serviceId, from, to });
        if (cancelled) return;
        setReport(next);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [period, unitId, serviceId, from, to, customInvalid]);

  return (
    <Section
      title="Atendimentos realizados por sala"
      aside={
        <div role="radiogroup" aria-label="Período" className="flex rounded-full bg-muted p-[3px]">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={cn("h-8 rounded-full px-3.5 text-[13px] font-bold", period === p.id ? "bg-primary text-primary-foreground" : "text-slate-700 hover:text-foreground")}
            >
              {p.label}
            </button>
          ))}
        </div>
      }
    >
      {report && !customPending && <p className="-mt-1.5 text-xs text-muted-foreground">{periodCaption(report)}</p>}
      {period === "custom" && (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {applied && !invalid && <span className="mr-auto text-xs text-muted-foreground">Período personalizado aplicado.</span>}
          {invalid && <span role="alert" className="mr-auto text-xs font-semibold text-warning">Informe um intervalo válido (a data inicial não pode ser depois da final).</span>}
          <span className="flex min-h-9 flex-wrap items-center gap-2 rounded-full border border-input bg-card px-3 py-1 text-[13px] font-bold">
            De
            <input aria-label="Data inicial" type="date" value={custom.fromDate} onChange={(e) => setCustom({ ...custom, fromDate: e.target.value })} className={pillInput} />
            <input aria-label="Hora inicial" type="time" value={custom.fromTime} onChange={(e) => setCustom({ ...custom, fromTime: e.target.value })} className={pillInput} />
            até
            <input aria-label="Data final" type="date" value={custom.toDate} onChange={(e) => setCustom({ ...custom, toDate: e.target.value })} className={pillInput} />
            <input aria-label="Hora final" type="time" value={custom.toTime} onChange={(e) => setCustom({ ...custom, toTime: e.target.value })} className={pillInput} />
          </span>
          <button type="button" onClick={apply} className="h-9 rounded-full bg-slate-900 px-3.5 text-[12.5px] font-bold text-white">Aplicar</button>
        </div>
      )}
      {failed && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os atendimentos por sala.</p>}
      {report && !customPending && (report.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem salas para exibir.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead>
              <tr className="text-left text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted-foreground">
                <th scope="col" className="py-2 pr-3">Sala</th>
                <th scope="col" className="py-2 pr-3">Etapa</th>
                <th scope="col" className="py-2 pr-3">Realizados</th>
                <th scope="col" className="py-2 pr-3">Tempo médio</th>
                <th scope="col" className="py-2 pr-3">Ausentes</th>
                <th scope="col" className="py-2 pr-3">Cancelados</th>
                <th scope="col" className="py-2">Operadores no período</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r) => (
                <tr key={r.roomId} className="border-t border-border">
                  <th scope="row" className="py-3 pr-3 text-left font-extrabold">{r.name}</th>
                  <td className="py-3 pr-3 text-slate-700">{r.stage || "–"}</td>
                  <td className="py-3 pr-3 text-[15px] font-extrabold tabular-nums text-secondary-foreground">{r.attended}</td>
                  <td className="py-3 pr-3 tabular-nums">{min(r.avgServiceMin)}</td>
                  <td className="py-3 pr-3 tabular-nums">{r.absent}</td>
                  <td className={cn("py-3 pr-3 tabular-nums", r.cancelled > 0 && "text-secondary-foreground")}>{r.cancelled}</td>
                  <td className="py-3 text-slate-700">{r.operators.length ? r.operators.join(", ") : "Sem atendimento"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border font-extrabold">
                <th scope="row" className="py-3 pr-3 text-left">Total</th>
                <td />
                <td className="py-3 pr-3 text-[15px] tabular-nums text-secondary-foreground">{report.total.attended}</td>
                <td className="py-3 pr-3 tabular-nums">{min(report.total.avgServiceMin)}</td>
                <td className="py-3 pr-3 tabular-nums">{report.total.absent}</td>
                <td className="py-3 pr-3 tabular-nums">{report.total.cancelled}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      ))}
    </Section>
  );
}
