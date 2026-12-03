import React from "react";
import { AlertTriangle, Check } from "lucide-react";
import { Progress } from "@/components/ui/progress";

export interface StepperBarStep {
  id: string;
  label: string;
}

interface StepperBarProps {
  steps: readonly StepperBarStep[];
  /** Índice (0-based) da etapa atual. */
  current: number;
  /** Maior etapa já liberada: as até ela podem ser reabertas pelo clique. */
  maxReached: number;
  onSelect: (index: number) => void;
  /** `aria-label` da navegação (padrão: wizard de agenda do admin). */
  navLabel?: string;
  /** `aria-label` da barra de progresso. */
  progressLabel?: string;
  /** Etapas com erro de validação (ícone, texto para leitor de tela e borda vermelha); ignora a etapa atual, que mostra os erros nos campos. */
  invalidSteps?: ReadonlySet<number>;
}

const NO_INVALID: ReadonlySet<number> = new Set();

/** Barra de passos do wizard: etapa atual com `aria-current="step"`; só as já liberadas são clicáveis. */
export const StepperBar: React.FC<StepperBarProps> = ({
  steps, current, maxReached, onSelect,
  navLabel = "Etapas da agenda",
  progressLabel = "Progresso do cadastro da agenda",
  invalidSteps = NO_INVALID,
}) => {
  const percent = Math.round(((current + 1) / steps.length) * 100);
  return (
    <nav aria-label={navLabel} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-black uppercase tracking-wider text-slate-700" aria-live="polite">
          Etapa {current + 1} de {steps.length}: {steps[current]?.label}
        </p>
      </div>
      <Progress value={percent} aria-label={progressLabel} className="h-2 bg-emerald-100 [&>div]:bg-gradient-to-r [&>div]:from-emerald-600 [&>div]:to-teal-700" />
      <ol className="flex gap-1 overflow-x-auto pb-1 custom-scrollbar">
        {steps.map((step, i) => {
          const done = i < current;
          const isCurrent = i === current;
          const reachable = i <= maxReached && !isCurrent;
          const invalid = !isCurrent && invalidSteps.has(i);
          const cls = `flex items-center gap-2 min-h-[44px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            isCurrent
              ? "bg-gradient-to-r from-emerald-600 to-teal-700 text-white border-transparent shadow-sm"
              : done
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-white/70 text-slate-600 border-slate-200"
          } ${invalid ? "!border-red-500 !border-2" : ""}`;
          const content = (
            <>
              <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black ${isCurrent ? "bg-white/25" : done ? "bg-emerald-600 text-white" : "bg-slate-100"}`}>
                {done ? <Check className="w-3 h-3" /> : i + 1}
              </span>
              <span>{step.label}</span>
              {done && <span className="sr-only"> (concluída)</span>}
              {invalid && (
                <>
                  <AlertTriangle aria-hidden="true" className="w-4 h-4 text-red-600" />
                  <span className="sr-only"> (com erro)</span>
                </>
              )}
            </>
          );
          return (
            <li key={step.id} className="shrink-0">
              {reachable ? (
                <button type="button" className={`${cls} hover:bg-emerald-100`} onClick={() => onSelect(i)}>{content}</button>
              ) : (
                <span className={`${cls} ${isCurrent ? "" : "opacity-70"}`} aria-current={isCurrent ? "step" : undefined}>{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
