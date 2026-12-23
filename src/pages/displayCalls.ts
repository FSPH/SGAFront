/**
 * Só uma senha realmente CHAMADA (status "called") entra na fila do painel: ganha destaque, sino e voz.
 * Entradas das chamadas recentes que já seguiram adiante (finalizada, ausente, em atendimento...) são só histórico e nunca anunciam,
 * para o painel de uma sala não falar a chamada de outra.
 */
const CALLED = new Set(["called", "chamado"]);

export function isAnnounceableCall(ticket: { status?: string | null }): boolean {
  return CALLED.has((ticket.status ?? "").toLowerCase());
}

/**
 * Ticket como o painel o recebe (GET /display, DisplayController): `status` é um dos TICKET_STATUSES do back
 * (waiting, called, in_service, paused, finished, cancelled, absent, perdida, unfit). Os aliases em português e as flags
 * booleanas são de payloads legados que podem estar no histórico salvo no localStorage da TV.
 */
export interface DisplayTicketLike {
  status?: string | null;
  atendido?: boolean | number;
  is_finished?: boolean | number;
  concluido?: boolean | number;
  emAtendimento?: boolean | number;
}

const FINISHED = new Set(["finished", "finalizado", "atendido", "concluido"]);
const CANCELLED = new Set(["cancelled"]);
const UNFIT = new Set(["unfit"]);
const LOST = new Set(["perdida", "perdido"]);
const ABSENT = new Set(["absent", "ausente"]);
const IN_SERVICE = new Set(["in_service", "inservice", "em_atendimento"]);
const PAUSED = new Set(["paused", "pausado"]);
const WAITING = new Set(["waiting"]);

const statusOf = (t: DisplayTicketLike): string => (t.status ?? "").toLowerCase();
const hasFinishedFlag = (t: DisplayTicketLike): boolean => !!(t.atendido || t.is_finished || t.concluido);

/** Senha que já saiu do fluxo (atendida, cancelada, inapta, perdida ou ausente): não pode seguir como "chamada atual". */
export function isClosedCall(ticket: DisplayTicketLike): boolean {
  const s = statusOf(ticket);
  return FINISHED.has(s) || CANCELLED.has(s) || UNFIT.has(s) || LOST.has(s) || ABSENT.has(s) || hasFinishedFlag(ticket);
}

export interface DisplayCardStatus { label: string; tone: string }

/**
 * Selo do card no histórico do painel de TV. O painel é público: o selo nunca expõe motivo de cancelamento nem
 * resultado clínico (inapta aparece como "FINALIZADO"). Status desconhecido vira "SEM STATUS", nunca "EM ESPERA".
 */
export function displayCardStatus(ticket: DisplayTicketLike): DisplayCardStatus {
  const s = statusOf(ticket);
  if (CANCELLED.has(s)) return { label: "CANCELADA", tone: "bg-slate-200 text-slate-700 border-slate-300" };
  if (UNFIT.has(s)) return { label: "FINALIZADO", tone: "bg-[#DCFCE7] text-[#15803D] border-[#15803D]/20" };
  if (LOST.has(s)) return { label: "EXPIRADA", tone: "bg-slate-100 text-slate-600 border-slate-200" };
  if (FINISHED.has(s) || hasFinishedFlag(ticket)) return { label: "ATENDIDO", tone: "bg-[#DCFCE7] text-[#15803D] border-[#15803D]/20" };
  if (IN_SERVICE.has(s) || ticket.emAtendimento) return { label: "EM ATENDIMENTO", tone: "bg-[#DBEAFE] text-[#1D4ED8] border-[#1D4ED8]/20" };
  if (CALLED.has(s)) return { label: "CHAMADO", tone: "bg-[#FEF9C3] text-[#854D0E] border-[#854D0E]/20" };
  if (ABSENT.has(s)) return { label: "AUSENTE", tone: "bg-rose-100 text-rose-700 border-rose-200" };
  if (PAUSED.has(s)) return { label: "PAUSADO", tone: "bg-amber-100 text-amber-700 border-amber-200" };
  if (WAITING.has(s)) return { label: "EM ESPERA", tone: "bg-slate-100 text-slate-700 border-slate-200" };
  return { label: "SEM STATUS", tone: "bg-slate-100 text-slate-600 border-slate-200" };
}
