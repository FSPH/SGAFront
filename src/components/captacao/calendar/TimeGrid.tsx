import React, { useEffect, useMemo, useRef } from "react";
import type { AdminDayAppointmentItem } from "@/shared/captacao";
import { EventBlock } from "./EventBlock";
import { dayOfMonth, EVENT_MINUTES, groupByDay, hourBounds, layoutEvents, longDateWithWeekday, WEEKDAYS_SHORT, weekdayOf } from "./calendarLogic";

/** Altura de uma hora: 30 min = 32px, o bastante para horário + nome + situação em duas linhas. */
export const PX_PER_HOUR = 64;
const AXIS_PX = 56;
/** Respiro acima da primeira linha, para o rótulo de hora não ficar colado no cabeçalho. */
const TOP_PAD = 12;

interface TimeGridProps {
  days: string[];
  items: AdminDayAppointmentItem[];
  today: string;
  /** Minutos atuais (no fuso da agenda) para a linha vermelha; null = ocultar. */
  nowMin: number | null;
  unitName: (id: number) => string;
  renderActions: (a: AdminDayAppointmentItem) => React.ReactNode;
  onSelectDay: (day: string) => void;
}

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** Grade por hora (Dia = 1 coluna; Semana = 7), cabeçalho fixo e blocos posicionados por horário. */
export const TimeGrid: React.FC<TimeGridProps> = ({ days, items, today, nowMin, unitName, renderActions, onSelectDay }) => {
  const scroller = useRef<HTMLDivElement>(null);
  const byDay = useMemo(() => groupByDay(items), [items]);
  const laid = useMemo(() => new Map(days.map((d) => [d, layoutEvents(byDay.get(d) ?? [])])), [days, byDay]);
  const all = [...laid.values()].flat();
  const { startHour, endHour } = hourBounds(all.map((e) => e.startMin));
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const height = (endHour - startHour) * PX_PER_HOUR;
  const firstMin = all.length ? Math.min(...all.map((e) => e.startMin)) : null;
  const yOf = (min: number) => ((min - startHour * 60) / 60) * PX_PER_HOUR;
  const multi = days.length > 1;
  const cols = `${AXIS_PX}px repeat(${days.length}, minmax(${multi ? "7.5rem" : "12rem"}, 1fr))`;

  // Abre já na faixa útil: primeiro agendamento (ou 08:00), com uma hora de folga.
  const scrollKey = days[0] + days.length;
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = Math.max(0, yOf(firstMin ?? 8 * 60) - PX_PER_HOUR);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao trocar de período
  }, [scrollKey]);

  return (
    <div ref={scroller} className="max-h-[70vh] overflow-auto rounded-2xl border border-slate-200 bg-white">
      <div className="min-w-max">
        <div className="sticky top-0 z-20 grid border-b border-slate-200 bg-white" style={{ gridTemplateColumns: cols }}>
          <div className="sticky left-0 z-30 bg-white" />
          {days.map((d) => {
            const isToday = d === today;
            const label = `${multi ? "Ver " : ""}${longDateWithWeekday(d)}${isToday ? ", hoje" : ""}`;
            return (
              <button key={d} type="button" aria-current={isToday ? "date" : undefined} aria-label={label} disabled={!multi} onClick={() => onSelectDay(d)}
                className="flex flex-col items-center gap-0.5 border-l border-slate-100 py-2 enabled:hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600">
                <span className={`text-[11px] font-black uppercase tracking-wider ${isToday ? "text-emerald-700" : "text-slate-600"}`}>{WEEKDAYS_SHORT[weekdayOf(d)]}</span>
                <span className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-lg font-black tabular-nums ${isToday ? "bg-emerald-600 text-white" : "text-slate-800"}`}>{dayOfMonth(d)}</span>
              </button>
            );
          })}
        </div>

        <div className="grid" style={{ gridTemplateColumns: cols, paddingTop: TOP_PAD }}>
          <div className="sticky left-0 z-10 bg-white" style={{ height }} aria-hidden="true">
            {hours.map((h, i) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-slate-600" style={{ top: i * PX_PER_HOUR }}>{hh(h)}</span>
            ))}
          </div>
          {days.map((d) => (
            <div key={d} className="relative border-l border-slate-100" style={{ height }}>
              {hours.map((h, i) => (
                <React.Fragment key={h}>
                  <div aria-hidden="true" className="absolute inset-x-0 border-t border-slate-200" style={{ top: i * PX_PER_HOUR }} />
                  <div aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-slate-100" style={{ top: i * PX_PER_HOUR + PX_PER_HOUR / 2 }} />
                </React.Fragment>
              ))}
              <ul aria-label={`Agendamentos de ${longDateWithWeekday(d)}`} className="absolute inset-0">
                {laid.get(d)!.map((e) => (
                  <EventBlock key={e.item.id} item={e.item} dayKey={d} unitName={unitName} renderActions={renderActions}
                    style={{ top: yOf(e.startMin), height: (EVENT_MINUTES / 60) * PX_PER_HOUR - 2, left: `${(e.col / e.cols) * 100}%`, width: `${100 / e.cols}%` }} />
                ))}
              </ul>
              {d === today && nowMin !== null && nowMin >= startHour * 60 && nowMin <= endHour * 60 && (
                <div role="presentation" data-testid="now-line" className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-600" style={{ top: yOf(nowMin) }}>
                  <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-red-600" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
