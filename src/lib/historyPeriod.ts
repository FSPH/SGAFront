import { PRESET_LABELS, presetRange, type PeriodPreset } from './periodPresets';

/** Períodos do Histórico: os presets do Analytics (mesma janela) + "Semestre", extensão própria do histórico. */
export type HistoryPeriod = Extract<PeriodPreset, 'today' | '7d' | '30d' | 'month' | 'custom'> | 'semester';

const SHARED: Exclude<HistoryPeriod, 'custom' | 'semester'>[] =['today', '7d', '30d', 'month'];

export const HISTORY_PERIODS: { key: HistoryPeriod; label: string }[] = [
  ...SHARED.map((key) => ({ key, label: PRESET_LABELS[key] })),
  { key: 'semester', label: 'Semestre' },
  { key: 'custom', label: PRESET_LABELS.custom },
];

/** "AAAA-MM-DD" -> meia-noite local desse dia. */
const startOfLocalDay = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/**
 * `date` deslocada `months` meses (hora local preservada). Se o dia não existe no mês de destino (ex.: 31/08 - 6 => fevereiro),
 * usa o último dia dele, em vez de "rolar" para o mês seguinte como o `setMonth` faz (31/08 viraria 03/03).
 */
function addMonthsClamped(date: Date, months: number): Date {
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(
    year, month, Math.min(date.getDate(), lastDay),
    date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds(),
  );
}

/**
 * Janela do histórico, terminando agora. Hoje, 7 dias, 30 dias e Este mês começam à meia-noite local do primeiro dia do
 * preset do Analytics (`presetRange`), então cobrem os mesmos dias que lá. Semestre volta 6 meses a partir de agora
 * (no último dia do mês de destino quando o dia de hoje não existe nele).
 */
export function periodRange(period: Exclude<HistoryPeriod, 'custom'>, now: Date = new Date()): { from: string; to: string } {
  if (period === 'semester') {
    return { from: addMonthsClamped(now, -6).toISOString(), to: now.toISOString() };
  }
  return { from: startOfLocalDay(presetRange(period, now).from).toISOString(), to: now.toISOString() };
}

/** Período personalizado ("AAAA-MM-DD" + "HH:mm"); null se faltar parte ou o fim vier antes do início. */
export function customRange(fromDate: string, fromTime: string, toDate: string, toTime: string): { from: string; to: string } | null {
  if (!fromDate || !toDate) return null;
  const from = new Date(`${fromDate}T${fromTime || '00:00'}:00`);
  const to = new Date(`${toDate}T${toTime || '23:59'}:59`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return null;
  return { from: from.toISOString(), to: to.toISOString() };
}
