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
  /** Selo de prioridade (ex.: "Prioritário"), quando houver. */
  priority?: string | null;
}

const Row: React.FC<{ label: string; value: string; muted?: boolean }> = ({ label, value, muted }) => (
  <div className="flex items-baseline justify-between gap-3 text-sm">
    <dt className="font-bold text-slate-600">{label}</dt>
    <dd className={cn("font-black text-right break-words min-w-0", muted ? "text-slate-500" : "text-slate-800")}>{value}</dd>
  </div>
);

/** Cartão em formato de ticket: unidade + SENHA, número, picote e dados. A animação acompanha `stage` (estado real da emissão). */
export const WalkInTicketPreview: React.FC<WalkInTicketPreviewProps> = ({ stage, unitName, ticketNumber, donorName, serviceName, priority }) => {
  // Data/hora fixadas por senha (a prévia usa o momento da montagem; a emitida, o da emissão).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcula ao trocar de senha de propósito
  const when = useMemo(() => new Date(), [ticketNumber]);
  const issued = ticketNumber != null;
  const printing = stage === "printing";

  return (
    <div className="space-y-3" data-testid="walkin-ticket" data-stage={stage}>
      <p role="status" aria-live="polite" className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black uppercase tracking-wider",
        stage === "printed" ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-white text-slate-700",
      )}>
        {stage === "printed" ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Printer className="w-3.5 h-3.5" aria-hidden="true" />}
        {STAGE_LABEL[stage]}
      </p>

      <article aria-label={issued ? `Senha ${ticketNumber}` : "Prévia da senha"} className={cn(
        "relative overflow-hidden rounded-2xl border border-slate-300 bg-white",
        stage === "printed" && "animate-[walkin-settle_250ms_ease-out] motion-reduce:animate-none",
      )}>
        <div key={ticketNumber ?? "preview"} className={cn(issued && "animate-[walkin-print_1.5s_ease-out_both] motion-reduce:animate-none")}>
          <header className="flex items-center justify-between gap-3 bg-slate-800 px-4 py-2 text-white">
            <span className="text-sm font-bold break-words min-w-0">{unitName}</span>
            <span className="text-xs font-black uppercase tracking-widest">Senha</span>
          </header>
          <div className="px-4 py-6 text-center">
            {priority && <p className="mb-2 text-xs font-black uppercase tracking-wide text-amber-900">{priority}</p>}
            <p className={cn(
              "text-6xl font-black tracking-wider tabular-nums transition-colors duration-200",
              issued ? "text-slate-800" : "text-slate-500",
              printing && "animate-[walkin-blink_1s_steps(1)_infinite] motion-reduce:animate-none",
            )} aria-label={issued ? `Senha ${ticketNumber}` : "Número ainda não definido"}>
              {ticketNumber ?? NEXT_NUMBER_PLACEHOLDER}
            </p>
          </div>
          <div className="relative" aria-hidden="true">
            <div className="border-t-2 border-dashed border-slate-300" />
            <span className="absolute -left-2.5 -top-2.5 size-5 rounded-full border border-slate-300 bg-slate-50" />
            <span className="absolute -right-2.5 -top-2.5 size-5 rounded-full border border-slate-300 bg-slate-50" />
          </div>
          <dl className="space-y-2 px-4 py-4">
            <Row label="Doador" value={donorName || "Nome do doador"} muted={!donorName} />
            <Row label="Serviço" value={serviceName || "Selecione o serviço"} muted={!serviceName} />
            <Row label="Data" value={when.toLocaleDateString("pt-BR")} />
            <Row label="Hora" value={when.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} />
          </dl>
        </div>
      </article>
    </div>
  );
};
