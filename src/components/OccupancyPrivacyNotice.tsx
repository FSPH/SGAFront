import { Info } from "lucide-react";

export const OCCUPANCY_PRIVACY_TEXT =
  "A inatividade (sem mouse/teclado/toque) é detectada apenas para liberar a vaga. " +
  "O administrador vê seu nome, horário de entrada e último sinal. " +
  "Seu nome e os tempos dos seus atendimentos ficam registrados para o administrador acompanhar o desempenho do atendimento.";

/** Aviso de transparência (LGPD) sobre a ocupação de sala. Texto sempre visível (não depende de hover). */
export function OccupancyPrivacyNotice({ className = "" }: { className?: string }) {
  return (
    <p
      data-testid="occupancy-privacy-notice"
      className={`flex items-start gap-1 text-[10px] leading-snug text-slate-500 ${className}`}
    >
      <Info className="w-3 h-3 mt-px shrink-0" aria-hidden="true" />
      <span>{OCCUPANCY_PRIVACY_TEXT}</span>
    </p>
  );
}
