import type { Room, Service } from "@/shared/types";

export const MAX_REASONS = 30;
export const MAX_REASON_LENGTH = 100;

/** "Permitido" ou "Só prioridades" (coluna Atend. normal). */
export const normalModeLabel = (s: Pick<Service, "allow_normal">): string => (s.allow_normal === false ? "Só prioridades" : "Permitido");

/** "Nenhuma sala" ou "3 salas: A, B…" (as duas primeiras). */
export function roomsSummary(names: readonly string[]): string {
  if (names.length === 0) return "Nenhuma sala";
  return `${names.length} ${names.length === 1 ? "sala" : "salas"}: ${names.slice(0, 2).join(", ")}${names.length > 2 ? "…" : ""}`;
}

/** Salas (da lista dada) que atendem o serviço. */
export const roomsOfService = (rooms: readonly Room[], serviceId: number | undefined): Room[] =>
  rooms.filter((r) => ((r.services ?? []) as { id: number }[]).some((s) => s.id === serviceId));

export const parsePriorityCodes = (csv: string | null | undefined): string[] => (csv ?? "").split(",").map((c) => c.trim()).filter(Boolean);
export const joinPriorityCodes = (codes: readonly string[]): string | null => (codes.length ? codes.join(",") : null);

/** Aviso sob "Prioridades atendidas" quando nenhuma está marcada. */
export function priorityWarning(allowNormal: boolean, selected: number): string | null {
  if (selected > 0) return null;
  return allowNormal ? "Nenhuma prioridade marcada. O serviço gera só senhas comuns." : "Este serviço atende só prioridades. Marque pelo menos uma, senão ele não gera senha.";
}

export interface ReasonDraft { id?: number; label: string }

/** Erro da lista de motivos (vazio, longo, repetido, muitos), ou `null` se serve. Motivos em branco são ignorados antes. */
export function reasonsError(list: readonly ReasonDraft[]): string | null {
  const seen = new Set<string>();
  if (list.length > MAX_REASONS) return `No máximo ${MAX_REASONS} motivos por serviço.`;
  for (const r of list) {
    const label = r.label.trim().replace(/\s+/g, " ");
    if (label.length > MAX_REASON_LENGTH) return `Cada motivo pode ter até ${MAX_REASON_LENGTH} caracteres.`;
    const key = label.toLowerCase();
    if (seen.has(key)) return `O motivo "${label}" está repetido.`;
    seen.add(key);
  }
  return null;
}

/** Tira os motivos em branco e normaliza espaços. */
export const cleanReasons = (list: readonly ReasonDraft[]): ReasonDraft[] =>
  list.map((r) => ({ ...r, label: r.label.trim().replace(/\s+/g, " ") })).filter((r) => r.label !== "");

/**
 * A lista de motivos mudou desde que o formulário abriu? (Comparação depois de `cleanReasons`; ordem conta, pois o PUT
 * grava na ordem enviada.) Sem mudança o PUT de motivos não é chamado; serviço novo sem motivo nunca chama.
 */
export function reasonsChanged(loaded: readonly ReasonDraft[], current: readonly ReasonDraft[]): boolean {
  const a = cleanReasons(loaded);
  const b = cleanReasons(current);
  return a.length !== b.length || a.some((r, i) => r.id !== b[i].id || r.label !== b[i].label);
}

export const HEX_COLOR = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;

/** Mensagem exibida depois de ativar/desativar. */
export const toggleNotice = (name: string, nowActive: boolean): string =>
  nowActive
    ? `${name} ativado. Volta a aparecer no totem, na recepção e no agendamento.`
    : `${name} desativado. Deixa de gerar senhas e sai do totem e da página de agendamento. As senhas em andamento seguem até o fim.`;
