import React, { useMemo } from "react";
import { Check, Printer } from "lucide-react";
import { cn } from "@/lib/utils";

export type TicketStage = "preview" | "printing" | "printed";

/** Sem endpoint de "próxima senha": a prévia mostra um placeholder neutro, nunca um número inventado. */
export const NEXT_NUMBER_PLACEHOLDER = "---";

const STAGE_LABEL: Record<TicketStage, string> = { preview: "Prévia", printing: "Imprimindo", printed: "Impressa" };

interface WalkInTicketPreviewProps {
  stage: TicketStage;
  unitName: string;
  /** Número real emitido; `null` antes de gerar. */
  ticketNumber: string | null;
  donorName: string;
  serviceName: string;
  /** Selo de prioridade (ex.: "Prioritário"), quando houver; sem ele o atendimento é Normal. */
  priority?: string | null;
}

const Row: React.FC<{ label: string; value: string; muted?: boolean }> = ({ label, value, muted }) => (
  <div className="flex justify-between gap-2.5 text-[13.5px]">
    <dt className="text-slate-600">{label}</dt>
    <dd className={cn("m-0 min-w-0 break-words text-right font-bold", muted && "text-slate-500")}>{value}</dd>
  </div>
);

/** Prévia da senha do protótipo: caixa tracejada com SENHA + número e os dados. A animação acompanha `stage` (estado real da emissão). */
export const WalkInTicketPreview: React.FC<WalkInTicketPreviewProps> = ({ stage, unitName, ticketNumber, donorName, serviceName, priority }) => {
  // Data/hora fixadas por senha (a prévia usa o momento da montagem; a emitida, o da emissão).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcula ao trocar de senha de propósito
  const when = useMemo(() => new Date(), [ticketNumber]);
  const issued = ticketNumber != null;
  const printing = stage === "printing";

  return (
    <div className="space-y-3" data-testid="walkin-ticket" data-stage={stage}>
      <p role="status" aria-live="polite" className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider",
        stage === "printed" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700",
      )}>
        {stage === "printed" ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Printer className="w-3.5 h-3.5" aria-hidden="true" />}
        {STAGE_LABEL[stage]}
      </p>

      <article aria-label={issued ? `Senha ${ticketNumber}` : "Prévia da senha"} className={cn(
        "flex flex-col gap-4",
        stage === "printed" && "animate-[walkin-settle_250ms_ease-out] motion-reduce:animate-none",
      )}>
        <div key={ticketNumber ?? "preview"} className={cn(
          "flex flex-col items-center gap-1 rounded-[14px] border-[1.5px] border-dashed border-input p-5",
          issued && "animate-[walkin-print_1.5s_ease-out_both] motion-reduce:animate-none",
        )}>
          <span className="text-xs font-extrabold uppercase tracking-[0.08em] text-slate-500">Senha</span>
          <span className="text-center text-xs font-bold text-slate-600 break-words">{unitName}</span>
          <span
            className={cn(
              "text-[46px] font-extrabold leading-[1.1] tabular-nums transition-colors duration-200",
              issued ? "text-secondary-foreground" : "text-slate-500",
              printing && "animate-[walkin-blink_1s_steps(1)_infinite] motion-reduce:animate-none",
            )}
            aria-label={issued ? `Senha ${ticketNumber}` : "Número ainda não definido"}
          >
            {ticketNumber ?? NEXT_NUMBER_PLACEHOLDER}
          </span>
        </div>
        <dl className="m-0 flex flex-col gap-2.5">
          <Row label="Doador" value={donorName || "Nome do doador"} muted={!donorName} />
          <Row label="Serviço" value={serviceName || "Selecione o serviço"} muted={!serviceName} />
          <Row label="Atendimento" value={priority ?? "Normal"} />
          <Row label="Data" value={when.toLocaleDateString("pt-BR")} />
          <Row label="Hora" value={when.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} />
        </dl>
      </article>
    </div>
  );
};
