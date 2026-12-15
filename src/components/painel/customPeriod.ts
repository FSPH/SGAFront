import { customRange } from "@/lib/historyPeriod";

export const DEFAULT_CUSTOM = { fromDate: "", fromTime: "00:00", toDate: "", toTime: "23:59" };

/**
 * Intervalo enviado à API no período personalizado. Com horas padrão (00:00–23:59) segue o contrato por dia (AAAA-MM-DD);
 * com horas ajustadas envia o instante (ISO), como o Histórico.
 */
export function customQuery(c: typeof DEFAULT_CUSTOM): { from: string; to: string } | null {
  const range = customRange(c.fromDate, c.fromTime, c.toDate, c.toTime);
  if (!range) return null;
  const wholeDays = (c.fromTime || "00:00") === "00:00" && (c.toTime || "23:59") === "23:59";
  return wholeDays ? { from: c.fromDate, to: c.toDate } : range;
}
