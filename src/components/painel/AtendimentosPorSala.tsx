import { useEffect, useState } from "react";
import { Section } from "@/components/ui/section";
import { liveService, type RoomReport, type RoomReportPeriod } from "@/services/liveService";
import { isoDay, periodCaption } from "./periodCaption";
import { customRange } from "@/lib/historyPeriod";
import { cn } from "@/lib/utils";

const REFRESH_MS = 30_000;
const PERIODS: { id: RoomReportPeriod; label: string }[] = [
  { id: "today", label: "Hoje" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
  { id: "custom", label: "Personalizado" },
];
/** Tabela "Atendimentos realizados por sala" do Painel, com período (Hoje, Semana, Mês ou personalizado). */
export function AtendimentosPorSala({ unitId, serviceId }: { unitId?: number; serviceId?: number }) {
  const today = isoDay(new Date());
  const [period, setPeriod] = useState<RoomReportPeriod>("today");
  const [draftFrom, setDraftFrom] = useState(today);
  const [draftFromTime, setDraftFromTime] = useState('00:00');
  const [draftTo, setDraftTo] = useState(today);
  const [draftToTime, setDraftToTime] = useState('23:59');
  const [applied, setApplied] = useState<{ from: string; to: string } | null>(null);
  const [report, setReport] = useState<RoomReport | null>(null);
  const [failed, setFailed] = useState(false);

  const from = period === "custom" ? (applied?.from ?? '') : today;
  const to   = period === "custom" ? (applied?.to   ?? '') : today;
  const customInvalid = period === "custom" && !applied;

  const applyCustom = () => {
    const result = customRange(draftFrom, draftFromTime, draftTo, draftToTime);
    if (result) setApplied(result);
  };

  useEffect(() => {
    if (customInvalid) return;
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
      title="Atendimentos realizados por operadores no período"
      aside={
        <div role="radiogroup" aria-label="Período" className="flex rounded-full border border-input bg-white p-[3px]">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={cn("h-8 rounded-full px-3.5 text-[13px] font-bold", period === p.id ? "bg-primary text-primary-foreground" : "text-slate-700")}
            >
              {p.label}
            </button>
          ))}
        </div>
      }
    >
      {report && !customInvalid && <p className="-mt-1.5 text-xs text-muted-foreground">{periodCaption(report)}</p>}
      {period === "custom" && (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {applied && <span className="mr-auto text-[12.5px] text-muted-foreground">Período personalizado aplicado.</span>}
          <span className="flex h-9 items-center gap-2 rounded-full border border-input bg-white px-3 text-[13px] font-bold">
            De
            <input aria-label="De" type="date" value={draftFrom} max={draftTo || undefined} onChange={(e) => setDraftFrom(e.target.value)} className="border-none bg-transparent" />
            <input aria-label="Hora inicial" type="time" value={draftFromTime} onChange={(e) => setDraftFromTime(e.target.value)} className="border-none bg-transparent" />
            até
            <input aria-label="Até" type="date" value={draftTo} min={draftFrom || undefined} max={today} onChange={(e) => setDraftTo(e.target.value)} className="border-none bg-transparent" />
            <input aria-label="Hora final" type="time" value={draftToTime} onChange={(e) => setDraftToTime(e.target.value)} className="border-none bg-transparent" />
          </span>
          <button type="button" onClick={applyCustom} disabled={!customRange(draftFrom, draftFromTime, draftTo, draftToTime)} className="h-9 rounded-full bg-slate-900 px-3.5 text-[12.5px] font-bold text-white disabled:opacity-40">Aplicar</button>
        </div>
      )}
      {failed && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os atendimentos por operador.</p>}
      {report && !customInvalid && (() => {
        const rows = report.operatorRows;
        // salas que não têm nenhum operador nos rows
        const roomsWithOp = new Set(rows.map((r) => r.roomId));
        const emptyRooms = report.rows.filter((r) => !roomsWithOp.has(r.roomId));
        const totalOperators = rows.length;
        return totalOperators === 0 && emptyRooms.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem operadores no período.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-[13px]">
              <thead>
                <tr className="text-left text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted-foreground">
                  <th scope="col" className="py-2 pr-3">Operador</th>
                  <th scope="col" className="py-2 pr-3">Sala</th>
                  <th scope="col" className="py-2 pr-3">Etapa</th>
                  <th scope="col" className="py-2 pr-3 text-right">Realizados</th>
                  <th scope="col" className="py-2 pr-3 text-right">Cancelados</th>
                  <th scope="col" className="py-2 pr-3 text-right">Tempo médio atend.</th>
                  <th scope="col" className="py-2 text-right">Tempo médio p/ chamar</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    <th scope="row" className="py-3 pr-3 text-left font-extrabold">{r.operatorName}</th>
                    <td className="py-3 pr-3 text-slate-700">{r.roomName}</td>
                    <td className="py-3 pr-3 text-slate-700">{r.stage || "–"}</td>
                    <td className="py-3 pr-3 text-right tabular-nums text-[15px] font-extrabold text-secondary-foreground">{r.attended}</td>
                    <td className={cn("py-3 pr-3 text-right tabular-nums", r.cancelled > 0 && "text-secondary-foreground font-semibold")}>{r.cancelled}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{r.avgServiceMin !== null ? `${r.avgServiceMin} min` : "–"}</td>
                    <td className="py-3 text-right tabular-nums">{r.avgCallToStartMin !== null ? `${r.avgCallToStartMin} min` : "–"}</td>
                  </tr>
                ))}
                {emptyRooms.map((r) => (
                  <tr key={`empty-${r.roomId}`} className="border-t border-border">
                    <th scope="row" className="py-3 pr-3 text-left font-normal text-muted-foreground italic">Sem atendimento</th>
                    <td className="py-3 pr-3 text-slate-700">{r.name}</td>
                    <td className="py-3 pr-3 text-slate-700">{r.stage || "–"}</td>
                    <td colSpan={4} />
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-extrabold">
                  <th scope="row" className="py-3 pr-3 text-left">{totalOperators} operador{totalOperators !== 1 ? "es" : ""}</th>
                  <td className="py-3 pr-3 text-muted-foreground font-normal text-[12px]">{report.rows.length} sala{report.rows.length !== 1 ? "s" : ""}</td>
                  <td />
                  <td className="py-3 pr-3 text-right tabular-nums text-[15px] text-secondary-foreground">{report.total.attended}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{report.total.cancelled}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{report.total.avgServiceMin !== null ? `${report.total.avgServiceMin} min` : "–"}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        );
      })()}
    </Section>
  );
}
