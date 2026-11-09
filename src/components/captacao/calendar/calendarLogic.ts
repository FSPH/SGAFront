import type { AdminDayAppointmentItem, AppointmentStatus } from "@/shared/captacao";
import { todayKey } from "../captacaoLogic";

/** Funções puras do calendário (datas como "YYYY-MM-DD"; aritmética em UTC para não sofrer com horário de verão). */

export type CalendarMode = "day" | "week" | "month";

const DAY_MS = 86_400_000;
const toUtc = (key: string): number => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t: number): string => new Date(t).toISOString().slice(0, 10);

export const addDays = (key: string, n: number): string => fromUtc(toUtc(key) + n * DAY_MS);
/** 0 = domingo. */
export const weekdayOf = (key: string): number => new Date(toUtc(key)).getUTCDay();
export const startOfWeek = (key: string): string => addDays(key, -weekdayOf(key));

/** Soma meses mantendo o dia (limitado ao último dia do mês de destino). */
export function addMonths(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}

export interface VisibleRange {
  from: string;
  to: string;
  /** Todos os dias exibidos (1, 7 ou 42). */
  days: string[];
}

/** Período visível: dia = 1; semana = dom–sáb; mês = grade 6×7 começando no domingo da semana do dia 1. */
export function visibleRange(mode: CalendarMode, anchor: string): VisibleRange {
  let first = anchor;
  let count = 1;
  if (mode === "week") { first = startOfWeek(anchor); count = 7; }
  if (mode === "month") { first = startOfWeek(`${anchor.slice(0, 8)}01`); count = 42; }
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));
  return { from: days[0], to: days[count - 1], days };
}

/** Navegação ‹ ›: dia ±1, semana ±7, mês ±1 (sempre para o dia 1 do mês, ancorando o título). */
export function shiftAnchor(mode: CalendarMode, anchor: string, dir: 1 | -1): string {
  if (mode === "day") return addDays(anchor, dir);
  if (mode === "week") return addDays(anchor, 7 * dir);
  return addMonths(`${anchor.slice(0, 8)}01`, dir);
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const WEEKDAYS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

const parts = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return { y, m: m - 1, d };
};

/** "3 de novembro de 2026" (para rótulos acessíveis). */
export function longDate(key: string): string {
  const { y, m, d } = parts(key);
  return `${d} de ${MONTHS[m]} de ${y}`;
}

/** "terça-feira, 3 de novembro de 2026". */
export function longDateWithWeekday(key: string): string {
  const w = WEEKDAYS[weekdayOf(key)];
  return `${w}${weekdayOf(key) >= 1 && weekdayOf(key) <= 5 ? "-feira" : ""}, ${longDate(key)}`;
}

/** Título do período: "novembro de 2026", "2 – 8 nov 2026", "terça, 3 de novembro". */
export function periodTitle(mode: CalendarMode, anchor: string): string {
  const a = parts(anchor);
  if (mode === "month") return `${MONTHS[a.m]} de ${a.y}`;
  if (mode === "day") return `${WEEKDAYS[weekdayOf(anchor)]}, ${a.d} de ${MONTHS[a.m]}`;
  const { from, to } = visibleRange("week", anchor);
  const f = parts(from);
  const t = parts(to);
  if (f.y !== t.y) return `${f.d} ${MONTHS_SHORT[f.m]} ${f.y} – ${t.d} ${MONTHS_SHORT[t.m]} ${t.y}`;
  if (f.m !== t.m) return `${f.d} ${MONTHS_SHORT[f.m]} – ${t.d} ${MONTHS_SHORT[t.m]} ${t.y}`;
  return `${f.d} – ${t.d} ${MONTHS_SHORT[t.m]} ${t.y}`;
}

export const dayOfMonth = (key: string): number => parts(key).d;
export const sameMonth = (a: string, b: string): boolean => a.slice(0, 7) === b.slice(0, 7);

// ─── Fuso da agenda ─────────────────────────────────────────────────────────

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
/** Minutos desde 00:00 de um instante ISO no fuso informado. */
export function minutesOfDay(iso: string, timeZone: string): number {
  let f = timeFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    timeFormatters.set(timeZone, f);
  }
  const p = f.formatToParts(new Date(iso));
  const get = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return (get("hour") % 24) * 60 + get("minute");
}

/** Data (YYYY-MM-DD) de um instante ISO no fuso informado. */
export const dateKeyIn = (iso: string, timeZone: string): string => todayKey(new Date(iso), timeZone);

// ─── Posicionamento ─────────────────────────────────────────────────────────

/** Duração visual de um agendamento (o slot não traz duração). */
export const EVENT_MINUTES = 30;
export const DEFAULT_START_HOUR = 6;
export const DEFAULT_END_HOUR = 22;

export interface PositionedEvent {
  item: AdminDayAppointmentItem;
  /** Minutos desde 00:00. */
  startMin: number;
  /** Coluna (0..cols-1) dentro do grupo de eventos sobrepostos. */
  col: number;
  cols: number;
}

/** Lado a lado: eventos que se sobrepõem formam um grupo e dividem a largura em `cols` colunas. */
export function layoutEvents(items: readonly AdminDayAppointmentItem[]): PositionedEvent[] {
  const sorted = items
    .map((item) => ({ item, startMin: minutesOfDay(item.slotStart, item.agendaTimezone) }))
    .sort((a, b) => a.startMin - b.startMin || a.item.id - b.item.id);
  const out: PositionedEvent[] = [];
  let group: PositionedEvent[] = [];
  let colEnds: number[] = [];
  let groupEnd = -1;
  const flush = () => {
    for (const e of group) e.cols = colEnds.length;
    out.push(...group);
    group = [];
    colEnds = [];
  };
  for (const { item, startMin } of sorted) {
    if (group.length > 0 && startMin >= groupEnd) flush();
    let col = colEnds.findIndex((end) => end <= startMin);
    if (col === -1) { col = colEnds.length; colEnds.push(0); }
    colEnds[col] = startMin + EVENT_MINUTES;
    groupEnd = Math.max(groupEnd, startMin + EVENT_MINUTES);
    group.push({ item, startMin, col, cols: 1 });
  }
  flush();
  return out;
}

/** Faixa de horas da grade: 06–22 por padrão, ampliada para caber qualquer agendamento. */
export function hourBounds(startMins: readonly number[]): { startHour: number; endHour: number } {
  if (startMins.length === 0) return { startHour: DEFAULT_START_HOUR, endHour: DEFAULT_END_HOUR };
  const min = Math.min(...startMins);
  const max = Math.max(...startMins);
  return {
    startHour: Math.min(DEFAULT_START_HOUR, Math.floor(min / 60)),
    endHour: Math.min(24, Math.max(DEFAULT_END_HOUR, Math.ceil((max + EVENT_MINUTES) / 60))),
  };
}

/** Agrupa os itens pela data no fuso da própria agenda. */
export function groupByDay(items: readonly AdminDayAppointmentItem[]): Map<string, AdminDayAppointmentItem[]> {
  const map = new Map<string, AdminDayAppointmentItem[]>();
  for (const it of items) {
    const k = dateKeyIn(it.slotStart, it.agendaTimezone);
    const list = map.get(k);
    if (list) list.push(it); else map.set(k, [it]);
  }
  return map;
}

/** Filtro local por nome (a busca do calendário não vai ao servidor); ignora acento e caixa. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
export const matchesName = (item: Pick<AdminDayAppointmentItem, "donorName" | "anonymized">, q: string): boolean =>
  !q.trim() || (!item.anonymized && fold(item.donorName ?? "").includes(fold(q.trim())));

// ─── Resumo mensal ──────────────────────────────────────────────────────────

export const SUMMARY_ORDER: readonly AppointmentStatus[] = ["AGENDADO", "PENDENTE_CONFIRMACAO", "COMPARECEU", "FALTOU", "CANCELADO", "EXPIRADO"];

const CHIP_FORMS: Record<AppointmentStatus, [string, string]> = {
  AGENDADO: ["agendado", "agendados"],
  PENDENTE_CONFIRMACAO: ["pendente", "pendentes"],
  COMPARECEU: ["compareceu", "compareceram"],
  FALTOU: ["faltou", "faltaram"],
  CANCELADO: ["cancelado", "cancelados"],
  EXPIRADO: ["expirado", "expirados"],
};

/** "5 agendados", "1 compareceu". */
export const chipLabel = (status: AppointmentStatus, n: number): string => `${n} ${CHIP_FORMS[status][n === 1 ? 0 : 1]}`;
