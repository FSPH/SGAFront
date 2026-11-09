import React, { useMemo } from "react";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";
import type { PublicAvailability, PublicSlot } from "@/shared/captacao";
import { addDays, dayParts, isLowAvailability, slotAvailabilityLabel } from "./agendarLogic";
import { cardCls, focusRing, secondaryBtn } from "./styles";

interface SlotPickerProps {
  availability: PublicAvailability | null;
  range: { from: string; to: string } | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedDate: string | null;
  selectedSlot: PublicSlot | null;
  onSelectDate: (date: string) => void;
  onSelectSlot: (slot: PublicSlot) => void;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from, i = 0; d <= to && i < 62; d = addDays(d, 1), i++) out.push(d);
  return out;
}

/**
 * Seletor de data (grade de dias da janela de até 31 dias dentro de `maxAdvanceDays`) + grade de horários.
 * Componente próprio: não há date-picker no design system. Dias sem vaga ficam desabilitados.
 */
export const SlotPicker: React.FC<SlotPickerProps> = ({
  availability, range: win, loading, error, onRetry, selectedDate, selectedSlot, onSelectDate, onSelectSlot,
  canPrev, canNext, onPrev, onNext,
}) => {
  const slotsByDate = useMemo(() => {
    const m = new Map<string, PublicSlot[]>();
    for (const d of availability?.days ?? []) {
      const open = d.slots.filter((s) => s.remaining > 0);
      if (open.length) m.set(d.date, open);
    }
    return m;
  }, [availability]);

  const dates = win ? datesBetween(win.from, win.to) : [];
  const slots = selectedDate ? slotsByDate.get(selectedDate) ?? [] : [];
  const rangeLabel = win ? `${dayParts(win.from).day}/${dayParts(win.from).month} a ${dayParts(win.to).day}/${dayParts(win.to).month}` : "";

  return (
    <div className="space-y-5">
      <section aria-labelledby="slot-day-title" className={`${cardCls} p-4 sm:p-5 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="slot-day-title" className="text-sm font-black uppercase tracking-wider text-slate-700">Escolha o dia</h2>
          <div className="flex items-center gap-1">
            <button type="button" className={`${secondaryBtn} !px-2`} onClick={onPrev} disabled={!canPrev || loading} aria-label="Dias anteriores">
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-bold text-slate-600 min-w-[96px] text-center" aria-live="polite">{rangeLabel}</span>
            <button type="button" className={`${secondaryBtn} !px-2`} onClick={onNext} disabled={!canNext || loading} aria-label="Próximos dias">
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {loading ? (
          <div aria-busy="true" className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            <span className="sr-only" role="status">Carregando horários…</span>
            {Array.from({ length: 14 }).map((_, i) => <div key={i} className="h-[68px] rounded-xl bg-slate-100 animate-pulse" />)}
          </div>
        ) : error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2">
            <p>{error}</p>
            <button type="button" onClick={onRetry} className="font-bold underline min-h-[44px]">Tentar novamente</button>
          </div>
        ) : (
          <>
            {slotsByDate.size === 0 && (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-700 text-center">
                {canNext ? "Não há horários nestes dias. Veja os próximos dias." : "Não há horários disponíveis no momento. Volte mais tarde."}
              </p>
            )}
            <div role="group" aria-label="Dias disponíveis" className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {dates.map((date) => {
                const open = slotsByDate.get(date);
                const p = dayParts(date);
                const selected = selectedDate === date;
                return (
                  <button
                    key={date}
                    type="button"
                    disabled={!open}
                    aria-pressed={selected}
                    aria-label={open ? `${p.long}, ${open.length === 1 ? "1 horário" : `${open.length} horários`}` : `${p.long}, sem horários`}
                    onClick={() => onSelectDate(date)}
                    className={`flex flex-col items-center justify-center min-h-[64px] rounded-xl border text-center transition-all ${focusRing} ${
                      selected
                        ? "bg-gradient-to-br from-emerald-700 to-teal-700 text-white border-transparent shadow-sm"
                        : open
                          ? "bg-white text-slate-800 border-slate-300 hover:bg-emerald-50 hover:border-emerald-400"
                          : "bg-slate-50 text-slate-500 border-slate-200 cursor-not-allowed"
                    }`}
                  >
                    <span className="text-[11px] font-bold uppercase" aria-hidden="true">{p.weekday}</span>
                    <span className="text-lg font-black leading-none" aria-hidden="true">{p.day}</span>
                    <span className="text-[11px] font-bold uppercase" aria-hidden="true">{p.month}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {selectedDate && !loading && !error && (
        <section aria-labelledby="slot-time-title" className={`${cardCls} p-4 sm:p-5 space-y-3`}>
          <h2 id="slot-time-title" className="text-sm font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-700" aria-hidden="true" /> Horários em {dayParts(selectedDate).long}
          </h2>
          {slots.length === 0 ? (
            <p className="text-sm text-slate-700">Sem horários neste dia. Escolha outro dia.</p>
          ) : (
            <div role="group" aria-label="Horários disponíveis" className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {slots.map((s) => {
                const selected = selectedSlot?.start === s.start;
                const availability = slotAvailabilityLabel(s.remaining, s.capacity);
                const low = isLowAvailability(s.remaining);
                return (
                  <button
                    key={s.start}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${s.time}, ${availability}`}
                    onClick={() => onSelectSlot(s)}
                    className={`flex flex-col items-center justify-center min-h-[52px] rounded-xl border px-2 transition-all ${focusRing} ${
                      selected
                        ? "bg-gradient-to-br from-emerald-700 to-teal-700 text-white border-transparent shadow-sm"
                        : "bg-white text-slate-800 border-slate-300 hover:bg-emerald-50 hover:border-emerald-400"
                    }`}
                  >
                    <span className="text-base font-black" aria-hidden="true">{s.time}</span>
                    <span aria-hidden="true" className={`text-[10px] font-bold ${selected ? "text-emerald-50" : low ? "text-amber-800" : "text-slate-600"}`}>{availability}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
