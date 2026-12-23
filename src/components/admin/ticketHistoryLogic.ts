import type { OperatorRef, TicketSummaryDTO, TimelineEventDTO } from "@/shared/types";

/** Sem dado (null/undefined/NaN/negativo): travessão. */
export const EMPTY_VALUE = "—";

/** Duração em minutos -> texto legível: "< 1 min", "12 min", "1h 05min", "2h 00min". */
export function formatMinutes(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(min) || min < 0) return EMPTY_VALUE;
  if (min < 1) return "< 1 min";
  const total = Math.round(min);
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}h ${String(m).padStart(2, "0")}min`;
}

/** "+X min" desde o evento anterior; vazio quando não há anterior. */
export function formatElapsedSincePrev(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(min) || min < 0) return "";
  return `+${formatMinutes(min)}`;
}

export function formatOperator(op: OperatorRef | null | undefined): string {
  const name = op?.name?.trim();
  return name ? name : EMPTY_VALUE;
}

export const EVENT_LABELS: Record<string, string> = {
  created: "Senha emitida",
  called: "Chamada",
  recalled: "Rechamada",
  started: "Atendimento iniciado",
  paused: "Pausada",
  resumed: "Retomada",
  finished: "Finalizada",
  absent: "Ausente",
  cancelled: "Cancelada",
  forwarded: "Encaminhada",
  lost: "Perdida (encerrada automaticamente)",
  admin_skipped: "Pulada pelo admin",
  admin_reverted: "Retornada pelo admin",
};

/** Tipo desconhecido (backend novo) cai no próprio código, sem quebrar a tela. */
export function eventLabel(type: string): string {
  return EVENT_LABELS[type] ?? type;
}

export interface SummaryBadges {
  /** Senha anterior ao registro de eventos: valores estimados. */
  estimated: boolean;
  /** Rastro incompleto: valores parciais. */
  partial: boolean;
}

export const ESTIMATED_TOOLTIP = "senha anterior ao registro de eventos";

export function summaryBadges(summary: TicketSummaryDTO | null | undefined): SummaryBadges {
  return { estimated: summary?.source === "legacy", partial: !!summary?.incomplete };
}

export interface TimelineItem {
  key: string;
  type: string;
  label: string;
  occurredAt: string;
  operator: string;
  room: string | null;
  step: string | null;
  reason: string | null;
  /** "+X min" ou "" (primeiro evento / desconhecido). */
  elapsed: string;
  /** Marco sintetizado a partir das datas do ticket (senha legada). */
  estimated: boolean;
}

export function toTimelineItems(events: TimelineEventDTO[]): TimelineItem[] {
  return [...events]
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime() || a.id - b.id)
    .map((e) => ({
      key: `ev-${e.id}`,
      type: e.event_type,
      label: eventLabel(e.event_type),
      occurredAt: e.occurred_at,
      operator: formatOperator(e.operator),
      room: e.room_name?.trim() || null,
      step: e.step_name?.trim() || null,
      reason: e.reason?.trim() || null,
      elapsed: formatElapsedSincePrev(e.elapsed_since_prev_min),
      estimated: false,
    }));
}

export interface LegacyTicketDates {
  created_at?: string | null;
  called_at?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
}

/** Senha legada (sem eventos): sintetiza Emitida/Chamada/Início/Fim com as datas do ticket. */
export function buildLegacyItems(t: LegacyTicketDates): TimelineItem[] {
  const marks: Array<[string, string | null | undefined]> = [
    ["created", t.created_at],
    ["called", t.called_at],
    ["started", t.started_at],
    ["finished", t.finished_at],
  ];
  const items: TimelineItem[] = [];
  let prevMs: number | null = null;
  for (const [type, at] of marks) {
    if (!at) continue;
    const ms = new Date(at).getTime();
    if (Number.isNaN(ms)) continue;
    items.push({
      key: `legacy-${type}`,
      type,
      label: eventLabel(type),
      occurredAt: at,
      operator: EMPTY_VALUE,
      room: null,
      step: null,
      reason: null,
      elapsed: prevMs == null ? "" : formatElapsedSincePrev(Math.max(0, (ms - prevMs) / 60000)),
      estimated: true,
    });
    prevMs = ms;
  }
  return items;
}

/** Hora legível pt-BR com data (dd/mm HH:mm:ss); vazio/ inválido -> travessão. */
export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return EMPTY_VALUE;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return EMPTY_VALUE;
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

const STATUS_VIEW: Record<string, { label: string; chip: string }> = {
  waiting: { label: "Aguardando", chip: "bg-slate-100 text-slate-700" },
  called: { label: "Chamado", chip: "bg-accent text-secondary-foreground" },
  in_service: { label: "Em atendimento", chip: "bg-accent text-secondary-foreground" },
  paused: { label: "Pausado", chip: "bg-amber-100 text-amber-800" },
  finished: { label: "Concluído", chip: "bg-green-100 text-green-800" },
  absent: { label: "Não compareceu", chip: "bg-red-100 text-red-800" },
  unfit: { label: "Inapto", chip: "bg-amber-100 text-amber-800" },
  cancelled: { label: "Cancelado", chip: "bg-slate-100 text-slate-700" },
  perdida: { label: "Perdida", chip: "bg-red-100 text-red-800" },
  perdido: { label: "Perdida", chip: "bg-red-100 text-red-800" },
};

/** Rótulo e selo (cores do protótipo) da situação de uma senha no histórico. */
export function historyStatus(status: string): { label: string; chip: string } {
  return STATUS_VIEW[status] ?? { label: status, chip: "bg-slate-100 text-slate-700" };
}

/** Horário da senha (HH:mm) para a coluna "Horário". */
/** "dd/MM/aaaa HH:mm" (o histórico cobre vários dias, então só a hora não basta). */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "–";
  const d = new Date(iso);
  return `${d.toLocaleDateString("pt-BR")} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

export function formatClock(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "–";
}
