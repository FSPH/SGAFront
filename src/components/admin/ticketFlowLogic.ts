import type { ActiveTicketDTO, MoveDirection } from "@/services/adminService";

export const REASON_MIN = 5;
export const REASON_MAX = 120;

/** Motivos catalogados da movimentação de senha (nunca texto livre: o motivo vai para o histórico da senha). */
export const MOVE_REASONS = ["Ajuste de fluxo pela coordenação", "Etapa feita fora do sistema", "Senha na etapa errada"] as const;
/** Motivo registrado ao desfazer uma movimentação. */
export const UNDO_REASON = "Desfazer movimentação";

export const STATUS_LABELS: Record<string, string> = {
  waiting: "Aguardando",
  called: "Chamada",
  in_service: "Em atendimento",
  paused: "Pausada",
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export const DIRECTION_LABELS: Record<MoveDirection, string> = { forward: "Pular", back: "Voltar" };

export interface MoveCheck {
  allowed: boolean;
  /** Motivo (tooltip) quando bloqueado. */
  reason: string | null;
}

/** Limites do workflow: sem etapa anterior não volta; sem próxima não pula. */
export function canMove(ticket: Pick<ActiveTicketDTO, "prev_step" | "next_step">, direction: MoveDirection): MoveCheck {
  if (direction === "back") {
    return ticket.prev_step ? { allowed: true, reason: null } : { allowed: false, reason: "Já está na primeira etapa do fluxo" };
  }
  return ticket.next_step ? { allowed: true, reason: null } : { allowed: false, reason: "Já está na última etapa do fluxo" };
}

export interface ReasonCheck {
  valid: boolean;
  /** Texto já sem espaços nas pontas (o que será enviado). */
  trimmed: string;
  error: string | null;
}

export function validateReason(raw: string): ReasonCheck {
  const trimmed = raw.trim();
  if (trimmed.length < REASON_MIN) return { valid: false, trimmed, error: `Informe o motivo (mínimo ${REASON_MIN} caracteres).` };
  if (trimmed.length > REASON_MAX) return { valid: false, trimmed, error: `Motivo muito longo (máximo ${REASON_MAX} caracteres).` };
  return { valid: true, trimmed, error: null };
}

/** Em chamada/atendimento/pausa o operador perde a senha (e notas não salvas). */
export function operatorLosesTicket(status: string): boolean {
  return status === "called" || status === "in_service" || status === "paused";
}

export function targetStep(ticket: Pick<ActiveTicketDTO, "prev_step" | "next_step">, direction: MoveDirection) {
  return direction === "back" ? ticket.prev_step : ticket.next_step;
}

/** Códigos de erro que significam "a senha mudou": mostrar aviso e atualizar a lista. */
const REFETCH_CODES = new Set(["STALE_STEP", "INVALID_TICKET_STATUS", "TICKET_NOT_FOUND", "FIRST_WORKFLOW_STEP", "LAST_WORKFLOW_STEP", "NO_WORKFLOW"]);

export function shouldRefetchOnError(code: string | undefined): boolean {
  return !!code && REFETCH_CODES.has(code);
}

const ERROR_MESSAGES: Record<string, string> = {
  REASON_REQUIRED: "Informe o motivo da movimentação.",
  REASON_TOO_LONG: `O motivo deve ter no máximo ${REASON_MAX} caracteres.`,
  INVALID_DIRECTION: "Direção de movimentação inválida.",
  INVALID_ID: "Senha inválida.",
  TICKET_NOT_FOUND: "A senha não foi encontrada. A lista foi atualizada.",
  INVALID_TICKET_STATUS: "A senha mudou de situação (foi finalizada ou alterada). A lista foi atualizada; confira e tente novamente.",
  STALE_STEP: "A senha já mudou de etapa. A lista foi atualizada; confira e tente novamente.",
  NO_WORKFLOW: "Esta senha não possui fluxo de etapas.",
  FIRST_WORKFLOW_STEP: "A senha já está na primeira etapa do fluxo.",
  LAST_WORKFLOW_STEP: "A senha já está na última etapa do fluxo.",
  TARGET_STEP_UNREACHABLE: "Não há sala/operador disponível para a etapa de destino.",
};

export const GENERIC_ERROR = "Não foi possível mover a senha. Tente novamente.";

export function moveErrorMessage(code: string | undefined): string {
  return (code && ERROR_MESSAGES[code]) || GENERIC_ERROR;
}

/** Ordena por fluxo, etapa atual e ordem de emissão (mais antiga primeiro). */
export function sortActiveTickets(tickets: ActiveTicketDTO[]): ActiveTicketDTO[] {
  return [...tickets].sort(
    (a, b) =>
      (a.workflow_name ?? "").localeCompare(b.workflow_name ?? "", "pt-BR") ||
      (a.current_step ?? 0) - (b.current_step ?? 0) ||
      new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime() ||
      a.id - b.id,
  );
}

/**
 * Ordenação de exibição.
 * Decisão: a regra existente NÃO prioriza senhas prioritárias (só fluxo > etapa > emissão), então mantemos assim:
 * dentro de cada coluna/lista a senha mais antiga (created_at) vem primeiro, que é quem espera há mais tempo.
 * created_at (e não o tempo no estado atual) mantém a ordem estável entre refetches.
 * - "stage": fluxo > etapa > mais antiga (padrão da lista; no kanban equivale a "oldest", pois já está por coluna)
 * - "oldest": mais antiga primeiro; "newest": mais recente primeiro.
 */
export type SortOrder = "stage" | "oldest" | "newest";

export const SORT_LABELS: Record<SortOrder, string> = {
  stage: "Por etapa (mais antiga primeiro)",
  oldest: "Mais antiga primeiro",
  newest: "Mais recente primeiro",
};

const createdMs = (t: Pick<ActiveTicketDTO, "created_at">) => {
  const ms = new Date(t.created_at ?? 0).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

export function sortTickets(tickets: ActiveTicketDTO[], order: SortOrder): ActiveTicketDTO[] {
  if (order === "stage") return sortActiveTickets(tickets);
  if (order === "oldest") return [...tickets].sort((a, b) => createdMs(a) - createdMs(b) || a.id - b.id);
  return [...tickets].sort((a, b) => createdMs(b) - createdMs(a) || b.id - a.id);
}

// ---------------------------------------------------------------------------
// Espera longa (destaque visual)
// ---------------------------------------------------------------------------

/** Acima disto (minutos na fila) a senha aguardando é destacada em âmbar. */
export const WAIT_WARN_MINUTES = 30;
/** Acima disto a senha aguardando é destacada em vermelho. */
export const WAIT_CRITICAL_MINUTES = 60;

export type WaitSeverity = "normal" | "warn" | "critical";

/** Só senhas aguardando são destacadas (em atendimento/chamada o tempo tem outro significado). Limiar estritamente maior. */
export function waitSeverity(t: Pick<ActiveTicketDTO, "status" | "created_at">, now: number): WaitSeverity {
  if (t.status !== "waiting" || !t.created_at) return "normal";
  const ms = new Date(t.created_at).getTime();
  if (Number.isNaN(ms)) return "normal";
  const minutes = (now - ms) / 60000;
  if (minutes > WAIT_CRITICAL_MINUTES) return "critical";
  if (minutes > WAIT_WARN_MINUTES) return "warn";
  return "normal";
}

// ---------------------------------------------------------------------------
// Paginação por coluna / lista
// ---------------------------------------------------------------------------

/** Cards renderizados por coluna antes de "Mostrar mais" (e tamanho do lote). */
export const COLUMN_PAGE_SIZE = 15;
/** Linhas por lote na visualização em lista. */
export const LIST_PAGE_SIZE = 50;

export function columnKey(groupKey: string, step: number | null): string {
  return `${groupKey}|${step ?? "none"}`;
}

export interface PageView {
  /** Quantos itens renderizar. */
  shown: number;
  remaining: number;
  /** Há mais para mostrar. */
  canMore: boolean;
  /** Foi expandido além do 1º lote (permite "Mostrar menos"). */
  canLess: boolean;
}

/** Com busca ativa mostra tudo que casou (sem paginar). `limit` undefined = 1º lote. */
export function pageView(total: number, limit: number | undefined, pageSize: number, showAll = false): PageView {
  if (showAll) return { shown: total, remaining: 0, canMore: false, canLess: false };
  const lim = Math.max(pageSize, limit ?? pageSize);
  const shown = Math.min(total, lim);
  return { shown, remaining: total - shown, canMore: total > shown, canLess: lim > pageSize && total > pageSize };
}

export function nextLimit(limit: number | undefined, pageSize: number): number {
  return Math.max(pageSize, limit ?? pageSize) + pageSize;
}

// ---------------------------------------------------------------------------
// Preferência de visualização (localStorage, tolerante a falhas)
// ---------------------------------------------------------------------------

export type ViewMode = "kanban" | "list";
export const VIEW_STORAGE_KEY = "ticketFlow.view";

export function parseViewMode(raw: string | null | undefined): ViewMode {
  return raw === "list" ? "list" : "kanban";
}

export function loadViewMode(): ViewMode {
  try {
    return parseViewMode(window.localStorage.getItem(VIEW_STORAGE_KEY));
  } catch {
    return "kanban";
  }
}

export function saveViewMode(mode: ViewMode): void {
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
  } catch {
    /* storage indisponível/cheio: a preferência só não persiste */
  }
}

export const WS_REFETCH_EVENTS =["ticket_created", "ticket_called", "ticket_started", "ticket_finished", "ticket_next_step"];

// ---------------------------------------------------------------------------
// Busca (client-side)
// ---------------------------------------------------------------------------

/** minúsculas, sem acentos, espaços colapsados e aparados. */
export function normalizeText(s: string | null | undefined): string {
  return (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Forma compacta da senha: sem espaços/hífens (ex.: "A-001" -> "a001"). */
export function compactTicketKey(s: string | null | undefined): string {
  return normalizeText(s).replace(/[\s\-_.]/g, "");
}

/** Remove zeros à esquerda de cada bloco numérico ("a001" -> "a1"; "b0" -> "b0"). */
export function stripLeadingZeros(s: string): string {
  return s.replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, ""));
}

/** Senha casa com a busca: ignora caixa, espaços, hífens e zeros à esquerda ("a1" acha "A001"). */
export function matchesTicketNumber(ticketNumber: string, query: string): boolean {
  const q = compactTicketKey(query);
  if (!q) return true;
  const key = compactTicketKey(ticketNumber);
  return key.includes(q) || stripLeadingZeros(key).includes(stripLeadingZeros(q));
}

/** Casa por número da senha, serviço, sala ou operador. Busca vazia casa tudo. */
export function matchesSearch(
  ticket: Pick<ActiveTicketDTO, "ticket_number" | "service_name" | "room_name" | "operator_name">,
  query: string,
): boolean {
  const text = normalizeText(query);
  if (!text) return true;
  if (matchesTicketNumber(ticket.ticket_number, query)) return true;
  return [ticket.service_name, ticket.room_name, ticket.operator_name].some((f) => normalizeText(f).includes(text));
}

export function filterTickets<T extends Pick<ActiveTicketDTO, "ticket_number" | "service_name" | "room_name" | "operator_name">>(
  tickets: T[],
  query: string,
): T[] {
  return normalizeText(query) ? tickets.filter((t) => matchesSearch(t, query)) : tickets;
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

/** Divide o texto destacando a 1ª ocorrência do termo (sem caixa/acentos); sem ocorrência, devolve o texto inteiro. */
export function splitHighlight(text: string, query: string): HighlightPart[] {
  const q = normalizeText(query);
  const whole = [{ text, match: false }];
  if (!q || !text) return whole;
  const chars = Array.from(text);
  // Mapeia char a char (acento removido + minúscula) para manter os índices alinhados ao texto original.
  const folded = chars.map((c) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase());
  if (folded.some((f) => f.length !== 1)) return whole;
  const at = folded.join("").indexOf(q);
  if (at < 0) return whole;
  return [
    { text: chars.slice(0, at).join(""), match: false },
    { text: chars.slice(at, at + q.length).join(""), match: true },
    { text: chars.slice(at + q.length).join(""), match: false },
  ].filter((p) => p.text);
}

// ---------------------------------------------------------------------------
// Agrupamento kanban e tempos
// ---------------------------------------------------------------------------

export interface FlowColumn {
  /** null = senha sem etapa. */
  step: number | null;
  name: string | null;
  tickets: ActiveTicketDTO[];
}

export interface FlowGroup {
  key: string;
  name: string;
  columns: FlowColumn[];
  count: number;
}

/**
 * Agrupa por fluxo e cria uma coluna por etapa conhecida (atual, anterior e próxima de qualquer senha),
 * para que colunas fiquem estáveis mesmo quando a busca esconde senhas. Com busca ativa, fluxos sem resultados somem.
 */
export function buildFlowGroups(all: ActiveTicketDTO[], visible: ActiveTicketDTO[], hideEmptyGroups: boolean): FlowGroup[] {
  const keyOf = (t: ActiveTicketDTO) => (t.workflow_id != null ? `w${t.workflow_id}` : `n${t.workflow_name ?? ""}`);
  const groups = new Map<string, { name: string; steps: Map<number | null, string | null>; visible: ActiveTicketDTO[] }>();
  const ensure = (t: ActiveTicketDTO) => {
    const k = keyOf(t);
    let g = groups.get(k);
    if (!g) {
      g = { name: t.workflow_name ?? "Sem fluxo", steps: new Map(), visible: [] };
      groups.set(k, g);
    }
    return g;
  };
  const setStep = (m: Map<number | null, string | null>, step: number | null, name: string | null | undefined, force: boolean) => {
    if (!m.has(step) || (force && name) || (!m.get(step) && name)) m.set(step, name ?? m.get(step) ?? null);
  };
  for (const t of all) {
    const g = ensure(t);
    setStep(g.steps, t.current_step, t.current_step_name, true);
    if (t.prev_step) setStep(g.steps, t.prev_step.step, t.prev_step.name, false);
    if (t.next_step) setStep(g.steps, t.next_step.step, t.next_step.name, false);
  }
  for (const t of visible) ensure(t).visible.push(t);
  const out: FlowGroup[] = [];
  for (const [key, g] of groups) {
    if (hideEmptyGroups && g.visible.length === 0) continue;
    const columns = [...g.steps.entries()]
      .sort(([a], [b]) => (a ?? Number.MAX_SAFE_INTEGER) - (b ?? Number.MAX_SAFE_INTEGER))
      .map(([step, name]) => ({ step, name, tickets: g.visible.filter((t) => t.current_step === step) }));
    out.push({ key, name: g.name, columns, count: g.visible.length });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export function countByStatus(tickets: Pick<ActiveTicketDTO, "status">[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of tickets) out[t.status] = (out[t.status] ?? 0) + 1;
  return out;
}

export function formatElapsed(minutes: number): string {
  if (minutes < 1) return "menos de 1 min";
  if (minutes < 60) return `${Math.floor(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return m ? `${h}h ${String(m).padStart(2, "0")}min` : `${h}h`;
}

export interface TicketTimer {
  label: string;
  minutes: number;
}

/** Tempo relevante para o status: na fila (emissão), chamada, em atendimento ou pausada. */
export function ticketTimer(
  t: Pick<ActiveTicketDTO, "status" | "created_at" | "called_at" | "started_at" | "paused_at">,
  now: number,
): TicketTimer | null {
  const [prefix, iso]: [string, string | null] =
    t.status === "in_service" ? ["Atendendo há", t.started_at]
      : t.status === "called" ? ["Chamada há", t.called_at]
        : t.status === "paused" ? ["Pausada há", t.paused_at]
          : ["Na fila há", t.created_at];
  const ref = iso ?? t.created_at;
  if (!ref) return null;
  const ms = new Date(ref).getTime();
  if (Number.isNaN(ms)) return null;
  const minutes = Math.max(0, (now - ms) / 60000);
  return { label: `${iso ? prefix : "Na fila há"} ${formatElapsed(minutes)}`, minutes };
}
