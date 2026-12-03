import type { PublicInviteCampaign } from "@/shared/captacaoConvite";

/** O convite público não traz o fuso da campanha: os prazos são exibidos em Brasília (padrão da Captação). */
const INVITE_TZ = "America/Sao_Paulo";

const dmy = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? { y: m[1], mo: m[2], d: m[3] } : null;
};

/** "2026-12-01"/"2026-12-12" -> "01 a 12/12/2026"; meses ou anos diferentes mostram as duas datas completas. */
export function formatInvitePeriod(startsOn: string, endsOn: string): string {
  const a = dmy(startsOn);
  const b = dmy(endsOn);
  if (!a || !b) return "—";
  if (startsOn === endsOn) return `${b.d}/${b.mo}/${b.y}`;
  if (a.y === b.y && a.mo === b.mo) return `${a.d} a ${b.d}/${b.mo}/${b.y}`;
  return `${a.d}/${a.mo}/${a.y} a ${b.d}/${b.mo}/${b.y}`;
}

/** ISO -> "11/12 às 18:00" (Brasília); `null`/inválido => `null` (sem limite além do período). */
export function formatInviteDeadline(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: INVITE_TZ })
    .formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")} às ${get("hour")}:${get("minute")}`;
}

/** Faixa etária em texto; `null` = sem limite. */
export function formatInviteAges(range: PublicInviteCampaign["faixaEtaria"]): string {
  if (!range) return "Sem limite de idade";
  if (range.max == null) return `A partir de ${range.min} anos`;
  return `De ${range.min} a ${range.max} anos`;
}

/** Iniciais (até 2) para o avatar do parceiro. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0]).toUpperCase();
}
