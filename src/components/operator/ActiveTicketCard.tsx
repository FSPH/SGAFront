import { Loader2, Phone } from "lucide-react";
import { PriorityBadge, type PriorityBadgeTicket } from "@/components/PriorityBadge";
import { cn } from "@/lib/utils";
import { primaryLabel } from "./operatorView";

export interface ActiveTicketVM extends PriorityBadgeTicket {
  id: number;
  ticket_number: string;
  status: string;
  service_name?: string | null;
  customer_name?: string | null;
  notes?: string | null;
  has_next_step?: boolean;
}

interface ActiveTicketCardProps {
  tickets: ActiveTicketVM[];
  activeId: number | null;
  onActive: (id: number) => void;
  /** Nome da etapa do fluxo em que esta sala atua (quando houver). */
  stepName?: string | null;
  /** Cronômetro já formatado (m:ss). */
  elapsed: string;
  /** Segundos restantes do bloqueio de "Rechamar" (0 = liberado). */
  recallSeconds: number;
  loading: boolean;
  notes: string;
  onNotes: (text: string) => void;
  onPrimary: () => void;
  onRecall: () => void;
  onAbsent: () => void;
  onForward: () => void;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  called: { label: "Chamada", cls: "bg-accent text-secondary-foreground" },
  in_service: { label: "Em atendimento", cls: "bg-green-100 text-green-800" },
  paused: { label: "Pausado", cls: "bg-amber-100 text-amber-800" },
  absent: { label: "Ausente", cls: "bg-red-100 text-red-800" },
};

const outlineBtn = "h-[46px] rounded-full border bg-white text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40";

/** Cartão "Atendimento em andamento": senha, ações (principal, rechamar, ausente), observações e encaminhamento. */
export function ActiveTicketCard(p: ActiveTicketCardProps) {
  const ticket = p.tickets.find((t) => t.id === p.activeId) ?? null;
  const st = ticket ? STATUS[ticket.status] ?? STATUS.called : null;
  const canForward = ticket && (ticket.status === "in_service" || ticket.status === "paused");
  const recallOff = !ticket || p.loading || p.recallSeconds > 0 || ticket.status === "in_service" || ticket.status === "paused";

  return (
    <section aria-label="Atendimento em andamento" className="flex min-w-0 flex-1 flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-[22px]">
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="text-[13px] font-extrabold uppercase tracking-[0.06em] text-slate-700">Atendimento em andamento</h2>
        {st && <span className={cn("rounded-full px-3 py-1 text-xs font-extrabold", st.cls)}>{st.label}</span>}
      </div>

      {p.tickets.length > 1 && (
        <div role="tablist" aria-label="Senhas em atendimento" className="flex gap-1.5 overflow-x-auto">
          {p.tickets.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={t.id === p.activeId} onClick={() => p.onActive(t.id)}
              className={cn("whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold", t.id === p.activeId ? "bg-accent text-secondary-foreground" : "bg-muted text-slate-600")}>
              {t.ticket_number}
            </button>
          ))}
        </div>
      )}

      {!ticket ? (
        <p className="py-10 text-center text-sm font-bold text-slate-400">Selecione um atendimento</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-3">
            <span className="rounded-2xl bg-primary px-[22px] py-3.5 text-4xl font-extrabold leading-none tracking-tight text-primary-foreground sm:text-[44px]">{ticket.ticket_number}</span>
            <div className="flex min-w-0 flex-col gap-1">
              {ticket.customer_name && <strong className="truncate text-xl">{ticket.customer_name}</strong>}
              <span className="text-sm text-muted-foreground">{[ticket.service_name, p.stepName && `etapa ${p.stepName}`].filter(Boolean).join(" · ")}</span>
              <PriorityBadge ticket={ticket} size="md" className="self-start" />
            </div>
            <span className="ml-auto text-[28px] font-extrabold tabular-nums text-secondary-foreground" aria-label="Tempo">{p.elapsed}</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button type="button" onClick={p.onPrimary} disabled={p.loading}
              className="h-[46px] rounded-full bg-slate-900 text-sm font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-50">
              {primaryLabel(ticket.status)}
            </button>
            <button type="button" onClick={p.onRecall} disabled={recallOff} className={cn(outlineBtn, "border-input text-foreground hover:bg-muted")}>
              {p.recallSeconds > 0 ? `${p.recallSeconds}s` : "Rechamar"}
            </button>
            <button type="button" onClick={p.onAbsent} disabled={p.loading || ticket.status === "absent"} className={cn(outlineBtn, "border-red-300 text-destructive hover:bg-red-50")}>
              Ausente
            </button>
          </div>
          <span className="-mt-2 text-xs leading-relaxed text-muted-foreground">
            <strong>Rechamar:</strong> mostra a senha de novo no painel de TV. <strong>Ausente:</strong> a pessoa não apareceu; a senha sai da fila e entra nos indicadores de ausência.
          </span>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] font-bold">Histórico de observações</span>
                <span className="text-xs text-muted-foreground">Anotações das etapas anteriores desta senha.</span>
              </span>
              <div className="min-h-24 flex-1 whitespace-pre-wrap rounded-xl bg-background p-3 text-[13px] leading-relaxed text-slate-700">
                {ticket.notes ? ticket.notes : <span className="italic text-slate-400">Nenhuma observação anterior.</span>}
              </div>
            </div>
            <label className="flex flex-col gap-2 text-[13px] font-bold">
              <span className="flex flex-col gap-0.5">
                Nova observação
                <span className="text-xs font-medium text-muted-foreground">Fica visível para as próximas etapas. Não aparece para o público.</span>
              </span>
              <textarea rows={4} value={p.notes} onChange={(e) => p.onNotes(e.target.value)} placeholder="Digite sua anotação aqui..."
                className="resize-none rounded-xl border border-input p-3 text-[13px] font-medium" />
            </label>
          </div>

          <button type="button" onClick={p.onForward} disabled={p.loading || !canForward}
            className="mt-auto flex h-[50px] items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-extrabold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
            {p.loading && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
            {ticket.has_next_step === false ? "Finalizar atendimento" : "Encaminhar atendimento"}
          </button>
          <span className="-mt-2 text-center text-xs text-muted-foreground">Envia a senha para a próxima etapa do fluxo ou finaliza o atendimento com um motivo.</span>
        </>
      )}
    </section>
  );
}

/** Estado vazio: ninguém em atendimento (o "Chamar próximo" fica no painel lateral). */
export function EmptyAttendance({ waiting }: { waiting: number }) {
  return (
    <section aria-label="Atendimento em andamento" className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-accent"><Phone className="size-8 text-primary" aria-hidden="true" /></span>
      <h2 className="text-2xl font-extrabold">Pronto para atender?</h2>
      <p className="text-sm text-muted-foreground">
        {waiting > 0 ? <>Há <strong className="text-primary">{waiting}</strong> {waiting === 1 ? "pessoa" : "pessoas"} na fila. Use <strong>Chamar próximo</strong>.</> : "Fila de espera vazia no momento."}
      </p>
    </section>
  );
}
