import React from "react";
import { AlertTriangle, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepperStep {
  id: string;
  label: string;
  /** Linha de apoio sob o nome da etapa (protótipo). */
  description?: string;
}

interface StepperProps {
  steps: readonly StepperStep[];
  /** Índice (0-based) da etapa atual. */
  current: number;
  /** Maior etapa já liberada: as até ela podem ser reabertas pelo clique. */
  maxReached: number;
  onSelect: (index: number) => void;
  /** `aria-label` da navegação (padrão: wizard de agenda do admin). */
  navLabel?: string;
  /** Etapas com erro de validação (ícone, texto para leitor de tela e borda vermelha); ignora a etapa atual, que mostra os erros nos campos. */
  invalidSteps?: ReadonlySet<number>;
  /** Marca as etapas anteriores como concluídas (visto). Desligue em navegação por seções (sem sequência). */
  showDone?: boolean;
}

const NO_INVALID: ReadonlySet<number> = new Set();

/**
 * Etapas do assistente em coluna fixa à esquerda (protótipo): círculo numerado, nome e descrição. A atual leva
 * `aria-current="step"` e a barra azul; as já liberadas são clicáveis; as concluídas mostram o visto.
 */
export const Stepper: React.FC<StepperProps> = ({
  steps, current, maxReached, onSelect,
  navLabel = "Etapas da agenda",
  invalidSteps = NO_INVALID,
  showDone = true,
}) => (
  <nav aria-label={navLabel} className="flex w-full flex-none flex-col gap-0.5 rounded-[14px] border border-border bg-card p-2.5 lg:sticky lg:top-4 lg:w-[236px] lg:self-start">
    <ol className="flex flex-col gap-0.5">
      {steps.map((step, i) => {
        const done = showDone && i < current;
        const isCurrent = i === current;
        const reachable = i <= maxReached && !isCurrent;
        const invalid = !isCurrent && invalidSteps.has(i);
        const cls = cn(
          "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left",
          isCurrent ? "bg-accent text-secondary-foreground shadow-[inset_3px_0_0_hsl(var(--primary))]" : "bg-white text-slate-700",
          reachable && "hover:bg-muted",
          invalid && "outline outline-2 outline-red-500",
        );
        const content = (
          <>
            <span aria-hidden="true" className={cn(
              "flex size-6 flex-none items-center justify-center rounded-full text-[11.5px] font-extrabold text-white",
              isCurrent ? "bg-primary" : done ? "bg-green-600" : "bg-slate-400",
            )}>
              {done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-px">
              <span className="text-[13px] font-bold">{step.label}</span>
              {step.description && <span className="text-[11.5px] font-medium text-slate-500">{step.description}</span>}
            </span>
            {done && <span className="sr-only"> (concluída)</span>}
            {invalid && (
              <>
                <AlertTriangle aria-hidden="true" className="ml-auto size-4 flex-none text-red-600" />
                <span className="sr-only"> (com erro)</span>
              </>
            )}
          </>
        );
        return (
          <li key={step.id}>
            {reachable ? (
              <button type="button" className={cls} onClick={() => onSelect(i)}>{content}</button>
            ) : (
              <span className={cn(cls, !isCurrent && "opacity-70")} aria-current={isCurrent ? "step" : undefined}>{content}</span>
            )}
          </li>
        );
      })}
    </ol>
  </nav>
);
