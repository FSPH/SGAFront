/** Presets de período compartilhados (Analytics e Histórico): mesmos rótulos e mesma janela de datas locais. */

export type PeriodPreset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

export const PRESET_LABELS: Record<PeriodPreset, string> = {
  today: "Hoje",
  yesterday: "Ontem",
  "7d": "7 dias",
  "30d": "30 dias",
  month: "Este mês",
  custom: "Personalizado",
};

/** Data local do navegador em "AAAA-MM-DD". */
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
