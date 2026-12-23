import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { captacaoService } from "@/services/captacaoService";
import type { AdminDayAppointmentItem, AppointmentStatus, CalendarDaySummary } from "@/shared/captacao";
import { attendanceErrorMessage, DAY_TZ, todayKey } from "../captacaoLogic";
import { CalendarToolbar } from "./CalendarToolbar";
import { MonthGrid } from "./MonthGrid";
import { TimeGrid } from "./TimeGrid";
import { matchesName, minutesOfDay, periodTitle, shiftAnchor, visibleRange, type CalendarMode } from "./calendarLogic";

interface CalendarViewProps {
  /** Data (AAAA-MM-DD) escolhida na lista: o calendário abre na semana/dia dela (padrão: hoje). */
  initialDate?: string;
  /** Filtros da tela. */
  unitId: string;
  status: AppointmentStatus | "";
  q: string;
  /** Incrementa para recarregar o período (após check-in/falta/detalhe). */
  reloadToken: number;
  unitName: (id: number) => string;
  renderActions: (a: AdminDayAppointmentItem) => React.ReactNode;
}

type Loaded =
  | { key: string; fetchKey: string; error: string }
  | { key: string; fetchKey: string; error: null; summary: CalendarDaySummary[]; items: AdminDayAppointmentItem[]; truncated: boolean };

/** No celular a visão padrão é Dia (a semana não cabe). */
const defaultMode = (): CalendarMode => {
  try { return typeof window !== "undefined" && window.matchMedia?.("(max-width: 639px)").matches ? "day" : "week"; } catch { return "week"; }
};

/** Calendário (Dia | Semana | Mês) dos agendamentos: mês usa o resumo; dia/semana usam os itens do período visível. */
export const CalendarView: React.FC<CalendarViewProps> = ({ initialDate, unitId, status, q, reloadToken, unitName, renderActions }) => {
  const [mode, setMode] = useState<CalendarMode>(defaultMode);
  const [anchor, setAnchor] = useState(() => initialDate || todayKey());
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [now, setNow] = useState(() => new Date());

  const range = useMemo(() => visibleRange(mode, anchor), [mode, anchor]);
  // `key` identifica o período+filtros (troca = skeleton); `fetchKey` também o recarregar (silencioso, mantém a grade).
  const key = `${mode}|${range.from}|${range.to}|${unitId}|${mode === "month" ? "" : status}`;
  const fetchKey = `${key}|${reloadToken}|${retry}`;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    // Respostas antigas (período/filtro já trocado) são descartadas.
    let cancelled = false;
    const base = { from: range.from, to: range.to, ...(unitId ? { unitId: Number(unitId) } : {}) };
    const run = async (): Promise<Loaded> => {
      try {
        if (mode === "month") {
          const r = await captacaoService.getCalendarSummary(base);
          return { key, fetchKey, error: null, summary: r.days, items: [], truncated: false };
        }
        const r = await captacaoService.listCalendarItems({ ...base, ...(status ? { status } : {}) });
        return { key, fetchKey, error: null, summary: [], items: r.items, truncated: r.truncated };
      } catch (e) {
        return { key, fetchKey, error: attendanceErrorMessage(e, "Não foi possível carregar o calendário.") };
      }
    };
    void run().then((r) => { if (!cancelled) setLoaded(r); });
    return () => { cancelled = true; };
  }, [fetchKey, key, mode, range.from, range.to, unitId, status]);

  const stale = !loaded || loaded.key !== key || (loaded.error !== null && loaded.fetchKey !== fetchKey);
  const today = todayKey(now);
  const ready = !stale && loaded.error === null ? loaded : null;
  const items = useMemo(() => (ready?.items ?? []).filter((i) => matchesName(i, q)), [ready, q]);
  const empty = !!ready && (mode === "month" ? ready.summary.length === 0 : items.length === 0);

  const selectDay = (day: string) => { setAnchor(day); setMode("day"); };
  const title = periodTitle(mode, anchor);

  return (
    <section aria-label="Calendário de agendamentos" className="space-y-3">
      <CalendarToolbar mode={mode} title={title} onMode={setMode} onToday={() => setAnchor(todayKey())} onShift={(d) => setAnchor((a) => shiftAnchor(mode, a, d))} />

      {ready?.truncated && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Há mais agendamentos do que cabem na tela; filtre por unidade ou situação.
        </p>
      )}
      {mode === "month" && q && (
        <p className="text-xs text-slate-600">A busca por nome vale para as visões Dia e Semana; o resumo do mês não a aplica.</p>
      )}
      {empty && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
          <Inbox className="h-4 w-4 shrink-0" aria-hidden="true" />
          {unitId || status || q ? "Nenhum agendamento neste período para os filtros selecionados." : "Nenhum agendamento neste período."}
        </p>
      )}

      <AsyncBlock loading={stale} error={stale ? null : loaded.error} onRetry={() => setRetry((n) => n + 1)} skeletonClassName="h-[28rem]">
        {ready && (mode === "month" ? (
          <MonthGrid days={range.days} anchor={anchor} today={today} summary={ready.summary} status={status} onSelectDay={selectDay} />
        ) : (
          <TimeGrid days={range.days} items={items} today={today} nowMin={minutesOfDay(now.toISOString(), DAY_TZ)} unitName={unitName}
            renderActions={renderActions} onSelectDay={selectDay} />
        ))}
      </AsyncBlock>
    </section>
  );
};
