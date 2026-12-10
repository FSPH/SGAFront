import type { TicketTracking } from "@/shared/ticketTracking";

export const STATUS_LABEL: Record<string, string> = {
  waiting: "Aguardando", called: "Sendo chamado", in_service: "Em atendimento", paused: "Atendimento pausado",
  finished: "Finalizada", absent: "Ausente", cancelled: "Cancelada",
};

export const statusLabel = (status: string): string => STATUS_LABEL[status] ?? status;

/** Senha que está sendo chamada (ou já em atendimento): a tela vira verde e o celular vibra. */
export const isBeingCalled = (status: string): boolean => status === "called";
export const isActiveNow = (status: string): boolean => status === "called" || status === "in_service";

/** Texto do cartão principal. */
export function headline(status: string): string {
  if (status === "called") return "Você está sendo chamado!";
  if (status === "in_service") return "Seu atendimento";
  if (status === "finished") return "Atendimento finalizado";
  if (status === "absent") return "Senha ausente";
  if (status === "cancelled") return "Senha cancelada";
  return "Sua senha";
}

/** "02/12 · 10:12" no horário local. */
export function issuedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "–";
  const day = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${day} · ${time}`;
}

/** Vibra só na transição para "chamada" (não a cada atualização). */
export const shouldVibrate = (previous: string | null, next: string): boolean => next === "called" && previous !== "called";

/** Quantas pessoas estão na frente (0 quando já foi chamada ou não está na fila). */
export const peopleAhead = (t: TicketTracking): number => (t.status === "waiting" ? t.queue.ahead : 0);

/** Fila só faz sentido enquanto a senha aguarda. */
export const showQueue = (t: TicketTracking): boolean => t.status === "waiting" && t.queue.line.length > 0;
