import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CalendarMode } from "./calendarLogic";

const MODES: { value: CalendarMode; label: string; prev: string; next: string }[] = [
  { value: "day", label: "Dia", prev: "Dia anterior", next: "Próximo dia" },
  { value: "week", label: "Semana", prev: "Semana anterior", next: "Próxima semana" },
  { value: "month", label: "Mês", prev: "Mês anterior", next: "Próximo mês" },
];

interface CalendarToolbarProps {
  mode: CalendarMode;
  title: string;
  onMode: (m: CalendarMode) => void;
  onToday: () => void;
  onShift: (dir: 1 | -1) => void;
}

/** Barra superior: Hoje, setas, título do período e seletor Dia | Semana | Mês. */
export const CalendarToolbar: React.FC<CalendarToolbarProps> = ({ mode, title, onMode, onToday, onShift }) => {
  const cur = MODES.find((m) => m.value === mode)!;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9 rounded-xl font-bold" onClick={onToday}>Hoje</Button>
      <div className="flex items-center">
        <Button type="button" variant="ghost" size="icon" className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9" aria-label={cur.prev} onClick={() => onShift(-1)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9" aria-label={cur.next} onClick={() => onShift(1)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <h3 aria-live="polite" className="flex-1 min-w-[10rem] text-lg font-black text-slate-800 first-letter:uppercase">{title}</h3>
      <div role="group" aria-label="Visão do calendário" className="flex rounded-xl border border-slate-200 bg-white p-0.5">
        {MODES.map((m) => (
          <button key={m.value} type="button" aria-pressed={mode === m.value} onClick={() => onMode(m.value)}
            className={`rounded-lg px-3 min-h-[44px] sm:min-h-9 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${mode === m.value ? "bg-emerald-600 text-white" : "text-slate-700 hover:bg-slate-100"}`}>
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
};
