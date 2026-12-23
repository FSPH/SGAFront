/** Formatação pt-BR (Intl) para o módulo de analytics. Nunca devolve "0" para valor ausente. */
export const EMPTY = "—";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function formatNumber(v: number | null | undefined, digits = 0): string {
  if (!isNum(v)) return EMPTY;
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

/** Percentual: recebe 0..100 (ex.: 87.5 -> "87,5%"). */
export function formatPercent(v: number | null | undefined, digits = 1): string {
  if (!isNum(v)) return EMPTY;
  return `${formatNumber(v, digits)}%`;
}

/** Minutos -> "30 s", "12,5 min", "1 h 05 min". */
export function formatMinutes(v: number | null | undefined): string {
  if (!isNum(v)) return EMPTY;
  if (v < 1) return `${formatNumber(Math.round(v * 60))} s`;
  if (v < 60) return `${formatNumber(v, 1)} min`;
  let h = Math.floor(v / 60);
  let m = Math.round(v - h * 60);
  if (m === 60) {
    h += 1;
    m = 0;
  }
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

/** Variação: "+12,3%" / "-4,0%"; "+2,0 p.p." para taxas. */
export function formatVariation(v: number | null | undefined, unit: string): string {
  if (!isNum(v)) return EMPTY;
  const sign = v > 0 ? "+" : v < 0 ? "-" : "";
  const abs = formatNumber(Math.abs(v), 1);
  return unit === "pct" || unit === "ratio" ? `${sign}${abs} p.p.` : `${sign}${abs}%`;
}

export function formatKpiValue(v: number | null | undefined, unit: string): string {
  switch (unit) {
    case "min": return formatMinutes(v);
    case "pct": return formatPercent(v);
    case "ratio": return formatNumber(v, 2);
    default: return formatNumber(v, 0);
  }
}

/** "2026-10-19" -> "19/10/2026" (sem passar por Date, evita deslocamento de fuso). */
export function formatDateISO(iso: string | null | undefined): string {
  if (!iso) return EMPTY;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : EMPTY;
}

export function formatDateTime(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return EMPTY;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone }).format(d);
}

export const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
export const formatHour = (h: number) => `${String(h).padStart(2, "0")}h`;

/** Rótulo de período do Analytics: "2026-11-24" -> "24/11/2026", "2026-11" -> "11/2026"; outros textos passam como vieram. */
export function formatBucketLabel(label: string | null | undefined): string {
  if (!label) return EMPTY;
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label);
  if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`;
  const mes = /^(\d{4})-(\d{2})$/.exec(label);
  return mes ? `${mes[2]}/${mes[1]}` : label;
}
