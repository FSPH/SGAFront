export type HistoryPeriod = 'hoje' | 'semana' | 'mes' | 'semestre' | 'pers';

export const HISTORY_PERIODS: { key: HistoryPeriod; label: string }[] = [
  { key: 'hoje', label: 'Hoje' },
  { key: 'semana', label: 'Semana' },
  { key: 'mes', label: 'Mês' },
  { key: 'semestre', label: 'Semestre' },
  { key: 'pers', label: 'Personalizado' },
];

/** Período do histórico: hoje desde 00:00; semana, mês e semestre terminam agora (7 dias, 1 mês e 6 meses atrás). */
export function periodRange(period: Exclude<HistoryPeriod, 'pers'>, now: Date = new Date()): { from: string; to: string } {
  const start = new Date(now);
  if (period === 'hoje') start.setHours(0, 0, 0, 0);
  else if (period === 'semana') start.setDate(start.getDate() - 7);
  else if (period === 'mes') start.setMonth(start.getMonth() - 1);
  else start.setMonth(start.getMonth() - 6);
  return { from: start.toISOString(), to: now.toISOString() };
}

/** Período personalizado ("AAAA-MM-DD" + "HH:mm"); null se faltar parte ou o fim vier antes do início. */
export function customRange(fromDate: string, fromTime: string, toDate: string, toTime: string): { from: string; to: string } | null {
  if (!fromDate || !toDate) return null;
  const from = new Date(`${fromDate}T${fromTime || '00:00'}:00`);
  const to = new Date(`${toDate}T${toTime || '23:59'}:59`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return null;
  return { from: from.toISOString(), to: to.toISOString() };
}
