import { useEffect, useRef } from "react";
import { useParams } from "react-router";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { headline, isActiveNow, isBeingCalled, issuedAt, peopleAhead, shouldVibrate, showQueue, statusLabel } from "@/components/ticket/ticketTrackingLogic";
import { useTicketTracking } from "@/components/ticket/useTicketTracking";
import sgaLogo from "@/asssets/logos/logo-sga.png";

const card = "rounded-[18px] border border-border bg-white";
const caption = "text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500";

/** /ticket/:ticketId: acompanhamento da senha no celular (cartão azul, verde quando chamada, posição e fila). */
export default function TicketView() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const { loading, notFound, error, ticket } = useTicketTracking(ticketId);
  const last = useRef<string | null>(null);

  // Vibra uma vez quando a senha passa a ser chamada.
  useEffect(() => {
    if (!ticket) return;
    if (shouldVibrate(last.current, ticket.status) && "vibrate" in navigator) navigator.vibrate([200, 100, 200, 100, 500]);
    last.current = ticket.status;
  }, [ticket]);

  if (loading) {
    return <div role="status" className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="size-10 animate-spin text-primary" aria-label="Carregando a senha" /></div>;
  }
  if (!ticket) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <p role="alert" className={cn(card, "max-w-sm p-6 text-center text-base font-semibold text-slate-700")}>
          {notFound ? "Senha não encontrada." : "Não foi possível carregar a senha agora. Tente de novo em instantes."}
        </p>
      </div>
    );
  }

  const called = isBeingCalled(ticket.status);
  const now = isActiveNow(ticket.status);
  const q = ticket.queue;

  return (
    <div className="min-h-screen bg-background px-4 py-[18px]">
      <div className="mx-auto flex max-w-[420px] flex-col gap-3.5">
        <header className="flex items-center gap-2.5">
          <img src={sgaLogo} alt="" className="size-[34px] object-contain" />
          <span className="flex flex-col"><strong className="text-lg leading-none text-primary">SGA</strong><span className="text-xs text-slate-600">{ticket.unit_name ?? "Gestão de Atendimento"}</span></span>
          {error && <span role="status" className="ml-auto rounded-full bg-[#FFFBEB] px-3 py-1 text-xs font-bold text-[#92400E]">Sem conexão. Tentando de novo…</span>}
        </header>

        <section aria-live="polite" className={cn("flex flex-col items-center gap-2 rounded-[22px] p-[22px] text-center text-white", called ? "bg-[#16A34A]" : "bg-primary")}>
          <span className="text-[13px] font-extrabold uppercase tracking-[0.08em]">{headline(ticket.status)}</span>
          <span className="text-[64px] font-extrabold leading-none tracking-[-0.03em]">{ticket.ticket_number}</span>
          {now && (
            <>
              <span className="text-base font-extrabold">{called ? "Dirija-se ao guichê imediatamente" : "Você está em atendimento"}</span>
              {ticket.room_name && <span className="rounded-[14px] bg-white px-[18px] py-1.5 text-[26px] font-extrabold text-[#1D4ED8]">{ticket.room_name}</span>}
            </>
          )}
          <span className="text-sm font-semibold">{ticket.service_name}</span>
        </section>

        <section className={cn(card, "grid grid-cols-2 gap-3 px-4 py-3.5")}>
          <div className="flex flex-col gap-1"><span className={caption}>Estado</span>
            <span className={cn("self-start rounded-full px-2.5 py-1 text-[12.5px] font-extrabold", called ? "bg-[#DCFCE7] text-[#166534]" : "bg-[#EAF1FF] text-[#1D4ED8]")}>{statusLabel(ticket.status)}</span>
          </div>
          <div className="flex flex-col gap-1"><span className={caption}>Emitida em</span><strong className="text-[15px]">{issuedAt(ticket.createdAt)}</strong></div>
          {ticket.priority_name && (
            <span className="col-span-2 flex items-center justify-center gap-1.5 rounded-[10px] bg-[#FEF3C7] px-2.5 py-1.5 text-center text-[12.5px] font-extrabold text-[#92400E]">
              Atendimento prioritário · {ticket.priority_name}
            </span>
          )}
        </section>

        <section className={cn(card, "flex flex-col gap-2.5 px-4 py-3.5")}>
          <span className={caption}>Chamada atual no painel</span>
          {q.current ? (
            <div className="flex items-center justify-between"><strong className="text-[26px]">{q.current.ticket_number}</strong><span className="text-sm font-bold text-slate-700">{q.current.room_name ?? ""}</span></div>
          ) : <span className="text-sm text-slate-600">Nenhuma chamada no momento.</span>}
        </section>

        {ticket.status === "waiting" && (
          <div className="grid grid-cols-2 gap-2.5">
            <section className={cn(card, "flex flex-col gap-1 p-3.5")}><span className="text-xs font-bold text-slate-600">Sua posição aproximada</span><strong className="text-[30px] leading-tight">{peopleAhead(ticket)}</strong><span className="text-xs text-slate-600">{peopleAhead(ticket) === 1 ? "pessoa na sua frente" : "pessoas na sua frente"}</span></section>
            <section className={cn(card, "flex flex-col gap-1 p-3.5")}><span className="text-xs font-bold text-slate-600">Pessoas aguardando</span><strong className="text-[30px] leading-tight">{q.waiting_total}</strong><span className="text-xs text-slate-600">em toda a unidade</span></section>
          </div>
        )}

        {showQueue(ticket) && (
          <section className={cn(card, "flex flex-col gap-1.5 px-4 py-3.5")}>
            <span className={caption}>Fila de espera</span>
            <ol aria-label="Fila de espera" className="flex flex-col gap-1.5">
              {q.line.map((f) => (
                <li key={f.position} aria-current={f.mine ? "true" : undefined} className={cn("flex items-center gap-3 rounded-[10px] px-2.5 py-2 text-sm", f.mine ? "bg-[#EAF1FF] font-extrabold text-[#1D4ED8]" : "text-slate-700")}>
                  <span>{f.position}º</span><strong className="flex-1">{f.ticketNumber}</strong>{f.mine && <span>Você</span>}
                </li>
              ))}
            </ol>
            {q.more > 0 && <span className="px-2.5 text-xs font-semibold text-slate-500">+{q.more} {q.more === 1 ? "pessoa" : "pessoas"} depois</span>}
          </section>
        )}

        <p className="m-0 text-center text-[12.5px] text-slate-600">Mantenha esta tela aberta para receber alertas vibratórios.</p>
      </div>
    </div>
  );
}
