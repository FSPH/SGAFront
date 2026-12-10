import type { Occupant, Room, Workflow } from "@/shared/types";
import { parseServerDate } from "@/utils/serverTime";
import { getOccupiedCount } from "@/hooks/roomEvents";

export const ROOM_TYPES = [
  { value: "guiche", label: "Guichê" },
  { value: "sala", label: "Sala" },
  { value: "consultorio", label: "Consultório" },
] as const;

export const roomTypeLabel = (type: string): string => ROOM_TYPES.find((t) => t.value === type)?.label ?? type;

/** Limite efetivo de operadores da sala (o da sala ou o padrão global). */
export const operatorLimit = (room: Pick<Room, "max_operators">, fallback = 1): number => room.max_operators ?? fallback;

/** "Sem ocupante" ou "2 de 3". */
export function occupancyText(room: Room, fallbackLimit = 1): string {
  const n = getOccupiedCount(room);
  return n === 0 ? "Sem ocupante" : `${n} de ${operatorLimit(room, fallbackLimit)}`;
}

/** "Ocupantes (2)" / "Ocupante (1)" (botão que abre a lista). */
export const occupantsButtonLabel = (n: number): string => (n === 1 ? "Ocupante (1)" : `Ocupantes (${n})`);

/** Iniciais (até 2) do nome do operador. */
export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
}

export const occupantName = (o: Pick<Occupant, "operator_id" | "operator_name">): string => o.operator_name?.trim() || `Operador #${o.operator_id}`;

/** Hora (HH:MM, horário local) em que o operador entrou na sala; vazio se a data é inválida. */
export function sinceTime(claimedAt: string | null | undefined): string {
  if (!claimedAt) return "";
  const ms = parseServerDate(claimedAt);
  if (Number.isNaN(ms)) return "";
  return new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** Texto da regra de alternância da sala (a regra é definida em cada etapa do fluxo). */
export function alternationText(count: number): string {
  return count > 0 ? `chama 1 normal após ${count} ${count === 1 ? "prioridade seguida" : "prioridades seguidas"}` : "desligada";
}

/** Valor do campo "máx. de operadores": vazio = padrão global (null); senão inteiro >= 1; inválido = `undefined`. */
export function parseOperatorLimit(raw: string): number | null | undefined {
  const t = raw.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 ? n : undefined;
}

/**
 * Regra de alternância que vale para a sala: a da primeira etapa (de fluxo ativo) em que ela atende e que tem regra própria;
 * sem etapa com regra, vale o valor antigo gravado na sala. `step` é o nome da etapa (ou null quando vem da sala).
 */
export function roomAlternation(room: Pick<Room, "id" | "priority_alternation_count">, workflows: readonly Workflow[]): { count: number; step: string | null } {
  for (const w of workflows) {
    if (w.is_active !== 1) continue;
    for (const st of w.steps ?? []) {
      const linked = ((st.rooms ?? []) as { id: number }[]).some((r) => r.id === room.id);
      if (linked && st.priority_alternation_count != null) return { count: st.priority_alternation_count, step: st.name };
    }
  }
  return { count: room.priority_alternation_count ?? 0, step: null };
}
