import type { RoomReport } from "@/services/liveService";

const dateBr = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const timeBr = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
export const isoDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

/** Texto do período abaixo do título ("Hoje, 02/12/2026, até agora (10:24)"). */
export function periodCaption(r: RoomReport): string {
  const to = `${dateBr(r.to)} (${timeBr(r.to)})`;
  if (r.period === "today") return `Hoje, ${dateBr(r.from)}, até agora (${timeBr(r.to)})`;
  if (r.period === "week") return `Semana, de ${dateBr(r.from)} até agora (${timeBr(r.to)})`;
  if (r.period === "month") return `Mês, de ${dateBr(r.from)} até agora (${timeBr(r.to)})`;
  return `De ${dateBr(r.from)} até ${to}`;
}
