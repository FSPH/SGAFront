import React from "react";
import { APPOINTMENT_STATUS_LABEL, type AppointmentStatus, type CalendarDaySummary } from "@/shared/captacao";
import { STATUS_STYLE } from "../AppointmentsPanel";
import { chipLabel, dayOfMonth, longDate, sameMonth, SUMMARY_ORDER, WEEKDAYS_SHORT } from "./calendarLogic";

const MAX_CHIPS = 3;

interface MonthGridProps {
  days: string[];
  anchor: string;
  today: string;
  summary: CalendarDaySummary[];
  /** Filtro de situação da tela: o resumo mostra só ela. */
  status: AppointmentStatus | "";
  onSelectDay: (day: string) => void;
}

/** Grade mensal 6×7 com chips por situação; clicar no dia abre a visão Dia. */
export const MonthGrid: React.FC<MonthGridProps> = ({ days, anchor, today, summary, status, onSelectDay }) => {
  const byDay = new Map(summary.map((d) => [d.date, d]));
  const chipsOf = (day: string) => SUMMARY_ORDER
    .filter((s) => !status || s === status)
    .map((s) => ({ s, n: byDay.get(day)?.counts[s] ?? 0 }))
    .filter((c) => c.n > 0);
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-black uppercase tracking-wider text-slate-600">
          {WEEKDAYS_SHORT.map((w) => <div key={w} className="py-2">{w}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const chips = chipsOf(day);
            const inMonth = sameMonth(day, anchor);
            const isToday = day === today;
            const label = `${longDate(day)}${isToday ? ", hoje" : ""}. ${chips.length ? chips.map((c) => chipLabel(c.s, c.n)).join(", ") : "Sem agendamentos"}. Abrir o dia`;
            return (
              <button key={day} type="button" aria-label={label} aria-current={isToday ? "date" : undefined} onClick={() => onSelectDay(day)}
                className={`flex min-h-[7rem] flex-col items-stretch gap-1 border-b border-r border-slate-100 p-1.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${inMonth ? "bg-white" : "bg-slate-50/60 opacity-60"}`}>
                <span className={`inline-flex h-7 w-7 items-center justify-center self-start rounded-full text-sm font-black tabular-nums ${isToday ? "bg-emerald-600 text-white" : "text-slate-800"}`}>
                  {dayOfMonth(day)}
                </span>
                {chips.slice(0, MAX_CHIPS).map((c) => (
                  <span key={c.s} title={APPOINTMENT_STATUS_LABEL[c.s]} className={`truncate rounded border px-1.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[c.s]}`}>
                    {chipLabel(c.s, c.n)}
                  </span>
                ))}
                {chips.length > MAX_CHIPS && <span className="px-1 text-[11px] font-bold text-slate-600">+{chips.length - MAX_CHIPS} situação(ões)</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
