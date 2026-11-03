import React from "react";
import { WEEKDAYS_SHORT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { WEEKDAYS_LONG } from "./captacaoLogic";

interface WeekdayPickerProps {
  /** Dias selecionados (0 = domingo … 6 = sábado). */
  value: number[];
  onChange: (value: number[]) => void;
  /** Rótulo acessível do grupo. */
  label: string;
  /** Seleção única: clicar troca o dia em vez de acumular. */
  single?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

/**
 * Botões alternáveis (aria-pressed) com o nome completo do dia no rótulo acessível.
 * Teclado: Tab entra no grupo; setas esquerda/direita movem o foco entre os dias; Espaço/Enter alterna.
 */
export const WeekdayPicker: React.FC<WeekdayPickerProps> = ({ value, onChange, label, single, disabled, invalid, describedBy }) => {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const toggle = (day: number) => {
    if (single) {
      onChange([day]);
      return;
    }
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b));
  };

  const onKeyDown = (e: React.KeyboardEvent, day: number) => {
    const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    refs.current[(day + delta + 7) % 7]?.focus();
  };

  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} aria-invalid={invalid || undefined} className="flex flex-wrap gap-1">
      {WEEKDAYS_SHORT.map((short, day) => {
        const pressed = value.includes(day);
        return (
          <button
            key={short}
            ref={(el) => { refs.current[day] = el; }}
            type="button"
            aria-pressed={pressed}
            aria-label={WEEKDAYS_LONG[day]}
            title={WEEKDAYS_LONG[day]}
            disabled={disabled}
            onClick={() => toggle(day)}
            onKeyDown={(e) => onKeyDown(e, day)}
            className={cn(
              "min-w-[44px] min-h-[44px] sm:min-h-[36px] px-2 rounded-lg border text-xs font-black uppercase tracking-wide transition-colors",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 disabled:opacity-50",
              pressed ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-300 text-slate-700 hover:bg-blue-50",
              invalid && !pressed && "border-red-500",
            )}
          >
            {short}
          </button>
        );
      })}
    </div>
  );
};
