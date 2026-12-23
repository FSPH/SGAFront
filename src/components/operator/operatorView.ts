import { parseServerDate } from "@/utils/serverTime";

/** Item do histórico recente como o /api/operator/state devolve (campos usados pela tela). */
export interface HistoryItem {
  id: number;
  ticket_number: string;
  service_name?: string | null;
  customer_name?: string | null;
  color?: string | null;
  status: string;
  _display_status?: string;
  finish_reason?: string | null;
  notes?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  updatedAt?: string | null;
  is_priority?: number | null;
  priority_type?: string | null;
  priority_name?: string | null;
  priority_emoji?: string | null;
  priority_icon?: string | null;
}

export type HistoryKind = "ok" | "aus" | "fin";
export type HistoryFilter = "todos" | HistoryKind;

const clock = (iso: string | null | undefined) =>
  iso ? new Date(parseServerDate(iso)).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";

/** Classifica e descreve um item do histórico: avançou/concluiu, ausente ou finalizado com motivo. */
/** Motivo em texto livre: só fica nas notas ("[CANCELADO]: motivo"), pois o evento guarda apenas o motivo catalogado. */
export function motivoDasNotas(notes?: string | null): string | null {
  if (!notes) return null;
  const todos = [...notes.matchAll(/\[CANCELADO\]:[ \t]*([^\n]+)/g)];
  const ultimo = todos[todos.length - 1]?.[1]?.trim();
  return ultimo || null;
}

export function describeHistory(h: HistoryItem): { kind: HistoryKind; info: string } {
  const status = h._display_status || h.status;
  const end = h.finishedAt ?? h.updatedAt ?? null;
  const at = clock(end);
  const minutes =
    h.startedAt && h.finishedAt ? Math.max(0, Math.round((parseServerDate(h.finishedAt) - parseServerDate(h.startedAt)) / 60000)) : null;
  const tail = [at, minutes !== null ? `${minutes} min` : ""].filter(Boolean).join(" · ");
  const join = (head: string) => (tail ? `${head} · ${tail}` : head);

  if (status === "absent") return { kind: "aus", info: join("Ausente ao chamado") };
  if (status === "cancelled") return { kind: "fin", info: join(`Finalizado: ${(h.finish_reason ?? motivoDasNotas(h.notes))?.toLowerCase() ?? "sem motivo informado"}`) };
  if (status === "unfit") return { kind: "fin", info: join(`Finalizado: ${h.finish_reason?.toLowerCase() ?? "inapto"}`) };
  if (status === "finished") return { kind: "ok", info: join("Concluído") };
  return { kind: "ok", info: join("Encaminhado") };
}

/** Aplica o filtro por resultado e a busca por senha/nome (sem acento relevante, caixa ignorada). */
export function filterHistory(items: HistoryItem[], filter: HistoryFilter, query: string): HistoryItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((h) => {
    if (filter !== "todos" && describeHistory(h).kind !== filter) return false;
    if (!q) return true;
    return h.ticket_number.toLowerCase().includes(q) || (h.customer_name ?? "").toLowerCase().includes(q);
  });
}

export function countHistory(items: HistoryItem[], filter: HistoryFilter): number {
  return filter === "todos" ? items.length : items.filter((h) => describeHistory(h).kind === filter).length;
}

/** Minutos inteiros de espera desde a emissão, com o relógio já corrigido pelo offset do servidor. */
export function waitMinutes(createdAt: string | undefined | null, nowMs: number): number {
  if (!createdAt) return 0;
  return Math.max(0, Math.floor((nowMs - parseServerDate(createdAt)) / 60000));
}

export const OUT_OF_ORDER_OPTIONS = [
  { code: "retorno_exame", label: "Retorno de exame ou documento" },
  { code: "necessidade_urgente", label: "Necessidade urgente" },
  { code: "senha_errada", label: "Senha emitida errada" },
  { code: "coordenacao", label: "Orientação da coordenação" },
] as const;

export type OutOfOrderCode = (typeof OUT_OF_ORDER_OPTIONS)[number]["code"];

/** Ação principal por situação: iniciar, pausar ou retomar. */
export function primaryLabel(status: string): string {
  return status === "in_service" ? "Pausar" : status === "paused" ? "Retomar" : "Iniciar";
}
