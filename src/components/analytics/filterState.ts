import type { AnalyticsFilterParams } from "@/services/analyticsService";
import { formatDateISO, formatHour } from "@/lib/format";

export type PeriodPreset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

export interface AnalyticsFilterState {
  preset: PeriodPreset;
  from: string;
  to: string;
  unitId?: number;
  serviceId?: number;
  priority: "all" | "priority" | "normal";
  status: string[];
  hourFrom?: number;
  hourTo?: number;
  compare: "none" | "previous";
}

export const PRESET_LABELS: Record<PeriodPreset, string> = {
  today: "Hoje",
  yesterday: "Ontem",
  "7d": "7 dias",
  "30d": "30 dias",
  month: "Este mês",
  custom: "Personalizado",
};

export const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "waiting", label: "Aguardando" },
  { value: "called", label: "Chamado" },
  { value: "in_service", label: "Em atendimento" },
  { value: "paused", label: "Pausado" },
  { value: "finished", label: "Concluído" },
  { value: "cancelled", label: "Cancelado" },
  { value: "absent", label: "Não compareceu" },
  { value: "perdida", label: "Perdida" },
  { value: "unfit", label: "Inapto" },
];

export const toISODate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

/** Intervalo [from,to] inclusivo (datas locais do navegador) para cada preset. */
export function presetRange(preset: Exclude<PeriodPreset, "custom">, now: Date = new Date()): { from: string; to: string } {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const shift = (days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  switch (preset) {
    case "today": return { from: toISODate(d), to: toISODate(d) };
    case "yesterday": return { from: toISODate(shift(-1)), to: toISODate(shift(-1)) };
    case "7d": return { from: toISODate(shift(-6)), to: toISODate(d) };
    case "30d": return { from: toISODate(shift(-29)), to: toISODate(d) };
    case "month": return { from: toISODate(new Date(d.getFullYear(), d.getMonth(), 1)), to: toISODate(d) };
  }
}

export function defaultFilters(now: Date = new Date()): AnalyticsFilterState {
  return { preset: "7d", ...presetRange("7d", now), priority: "all", status: [], compare: "none" };
}

/** Erros de validação do formulário (prevenção de erro antes de chamar a API). */
export function validateFilters(f: AnalyticsFilterState): string[] {
  const errors: string[] = [];
  if (!f.from || !f.to) errors.push("Informe a data inicial e a final.");
  else {
    if (f.from > f.to) errors.push("A data inicial não pode ser posterior à final.");
    const days = (Date.parse(f.to) - Date.parse(f.from)) / 86400000 + 1;
    if (days > 366) errors.push("O período máximo é de 366 dias.");
  }
  const hasFrom = f.hourFrom != null;
  const hasTo = f.hourTo != null;
  if (hasFrom !== hasTo) errors.push("Informe a hora inicial e a final da faixa de horário.");
  else if (hasFrom && hasTo && (f.hourFrom as number) > (f.hourTo as number)) {
    errors.push("A faixa de horário não pode cruzar a meia-noite (hora inicial maior que a final).");
  }
  return errors;
}

export function toApiParams(f: AnalyticsFilterState): AnalyticsFilterParams {
  return {
    from: f.from,
    to: f.to,
    unitId: f.unitId,
    serviceId: f.serviceId,
    priority: f.priority,
    status: f.status,
    hourFrom: f.hourFrom,
    hourTo: f.hourTo,
    compare: f.compare,
  };
}

export type ChipKey = "unit" | "service" | "priority" | "status" | "hours" | "compare";
export interface FilterChip { key: ChipKey; label: string }

/** Chips dos filtros ATIVOS além do período (que já é sempre visível). */
export function activeChips(
  f: AnalyticsFilterState,
  lookup: { units?: { id?: number; name: string }[]; services?: { id?: number; name: string }[] } = {}
): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.unitId != null) chips.push({ key: "unit", label: `Unidade: ${lookup.units?.find((u) => u.id === f.unitId)?.name ?? `#${f.unitId}`}` });
  if (f.serviceId != null) chips.push({ key: "service", label: `Serviço: ${lookup.services?.find((s) => s.id === f.serviceId)?.name ?? `#${f.serviceId}`}` });
  if (f.priority !== "all") chips.push({ key: "priority", label: f.priority === "priority" ? "Somente prioritários" : "Somente normais" });
  if (f.status.length > 0) {
    const names = f.status.map((s) => STATUS_OPTIONS.find((o) => o.value === s)?.label ?? s);
    chips.push({ key: "status", label: `Status: ${names.join(", ")}` });
  }
  if (f.hourFrom != null && f.hourTo != null) chips.push({ key: "hours", label: `Horário: ${formatHour(f.hourFrom)} às ${formatHour(f.hourTo)}` });
  if (f.compare === "previous") chips.push({ key: "compare", label: "Comparando com período anterior" });
  return chips;
}

export function removeChip(f: AnalyticsFilterState, key: ChipKey): AnalyticsFilterState {
  switch (key) {
    case "unit": return { ...f, unitId: undefined };
    case "service": return { ...f, serviceId: undefined };
    case "priority": return { ...f, priority: "all" };
    case "status": return { ...f, status: [] };
    case "hours": return { ...f, hourFrom: undefined, hourTo: undefined };
    case "compare": return { ...f, compare: "none" };
  }
}

/** "Limpar" mantém o período e remove os demais filtros. */
export function clearFilters(f: AnalyticsFilterState): AnalyticsFilterState {
  return { preset: f.preset, from: f.from, to: f.to, priority: "all", status: [], compare: "none" };
}

export const periodLabel = (f: { from: string; to: string }) =>
  f.from === f.to ? formatDateISO(f.from) : `${formatDateISO(f.from)} a ${formatDateISO(f.to)}`;
