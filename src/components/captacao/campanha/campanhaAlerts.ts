/** Alertas de ciclo de vida e ritmo da campanha (puro: `now` sempre injetado; datas no fuso da campanha). */
import { formatDateISO } from "@/lib/format";
import { isValidTimeZone, type CampaignDto, type CampaignIndicators } from "@/shared/captacaoCampanha";
import { todayKey } from "../captacaoLogic";
import { isoToZonedLocal } from "./campanhaLogic";

export const ENDING_SOON_DAYS = 3;
export const BOOKING_CLOSING_HOURS = 48;
/** Taxa de comparecimento (%) abaixo da qual o alerta de queda dispara. */
export const ATTENDANCE_ALERT_PCT = 75;
/** Participantes (compareceram + faltaram) mínimos para avaliar a taxa de comparecimento (evita ruído com poucos casos). */
export const MIN_ATTENDANCE_SAMPLE = 5;
/** Dias decorridos mínimos para avaliar o ritmo (evita ruído no primeiro dia). */
export const MIN_DAYS_FOR_PACE = 2;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DEFAULT_TZ = "America/Sao_Paulo";

export type CampanhaAlertTone = "warn" | "info" | "danger";
export interface CampanhaAlert {
  id: string;
  tone: CampanhaAlertTone;
  message: string;
  /** Título curto (ex.: "ritmo abaixo do necessário"); sem ele a tela mostra só o rótulo do tom e a mensagem. */
  title?: string;
}

export type AlertCampaign = Pick<CampaignDto, "effectiveStatus" | "startsOn" | "endsOn" | "timezone" | "goalDonors"> &
  Partial<Pick<CampaignDto, "bookingClosesAt">> & { indicators: CampaignIndicators };

const dayNumber = (key: string): number => {
  const [y, m, d] = key.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};

/** Datas da campanha em relação a "hoje" no fuso dela. */
export interface CampanhaClock {
  /** Dias do período (início e fim inclusive). */
  totalDays: number;
  /** Dias decorridos incluindo hoje (0 = não iniciada; no máximo `totalDays`). */
  elapsedDays: number;
  /** Dias restantes depois de hoje (0 no último dia ou depois). */
  remainingDays: number;
  /** Dias até o último dia (negativo = já terminou). */
  daysToEnd: number;
}

export function campanhaClock(c: Pick<AlertCampaign, "startsOn" | "endsOn" | "timezone">, now: Date): CampanhaClock {
  const tz = isValidTimeZone(c.timezone) ? c.timezone : DEFAULT_TZ;
  const today = dayNumber(todayKey(now, tz));
  const start = dayNumber(c.startsOn);
  const end = dayNumber(c.endsOn);
  const totalDays = Math.max(1, end - start + 1);
  const elapsedDays = Math.min(totalDays, Math.max(0, today - start + 1));
  return { totalDays, elapsedDays, remainingDays: Math.max(0, totalDays - elapsedDays), daysToEnd: end - today };
}

// ─── Números derivados dos indicadores ──────────────────────────────────────

export interface CampanhaPace {
  /** Doadores (compareceram) por dia decorrido. */
  perDay: number | null;
  /** Doadores por dia restante para chegar à meta; 0 se já atingida. */
  neededPerDay: number | null;
  /** Total projetado no fim do período mantendo o ritmo. */
  projection: number | null;
  /** % de comparecimento: compareceram / (compareceram + faltaram). */
  attendancePct: number | null;
}

/** Ritmo e projeção; `null` ("—" na tela) quando há divisão por zero ou a campanha não iniciou. */
export function campanhaPace(c: AlertCampaign, now: Date): CampanhaPace {
  const { attended, noShow } = c.indicators;
  const { elapsedDays, remainingDays } = campanhaClock(c, now);
  const perDay = elapsedDays > 0 ? attended / elapsedDays : null;
  const attendedTotal = attended + noShow;
  return {
    perDay,
    neededPerDay: elapsedDays > 0 && remainingDays > 0 ? Math.max(0, c.goalDonors - attended) / remainingDays : null,
    projection: perDay === null ? null : Math.round(attended + perDay * remainingDays),
    attendancePct: elapsedDays > 0 && attendedTotal > 0 ? Math.round((attended / attendedTotal) * 100) : null,
  };
}

// ─── Alertas ────────────────────────────────────────────────────────────────

interface AlertRule {
  id: string;
  tone: CampanhaAlertTone;
  title?: string;
  /** Devolve a mensagem quando a regra dispara; null caso contrário. */
  check: (c: AlertCampaign, now: Date, clock: CampanhaClock) => string | null;
}

const RULES: readonly AlertRule[] = [
  {
    id: "ending-soon", tone: "warn",
    check: (_c, _now, k) =>
      k.daysToEnd >= 0 && k.daysToEnd <= ENDING_SOON_DAYS
        ? k.daysToEnd === 0 ? "A campanha termina hoje." : `A campanha termina em ${k.daysToEnd} dia${k.daysToEnd > 1 ? "s" : ""}.`
        : null,
  },
  {
    id: "booking-closing", tone: "warn",
    check: (c, now) => {
      if (!c.bookingClosesAt) return null;
      const left = new Date(c.bookingClosesAt).getTime() - now.getTime();
      if (Number.isNaN(left) || left <= 0 || left > BOOKING_CLOSING_HOURS * HOUR_MS) return null;
      const local = isoToZonedLocal(c.bookingClosesAt, c.timezone);
      return `As inscrições fecham em ${formatDateISO(local.slice(0, 10))} às ${local.slice(11, 16)} (fuso da campanha).`;
    },
  },
  {
    id: "donors-pace", tone: "danger", title: "ritmo abaixo do necessário",
    check: (c, now, k) => {
      if (c.effectiveStatus !== "ACTIVE" || k.elapsedDays < MIN_DAYS_FOR_PACE || c.goalDonors <= 0) return null;
      const { perDay, neededPerDay } = campanhaPace(c, now);
      if (perDay === null || neededPerDay === null || perDay >= neededPerDay) return null;
      const n = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
      return `Para bater a meta são precisos ${n(neededPerDay)} participantes por dia; o ritmo atual é ${n(perDay)}.`;
    },
  },
  {
    id: "attendance-drop", tone: "warn", title: "taxa de comparecimento em queda",
    check: (c, now) => {
      if (c.effectiveStatus !== "ACTIVE" || c.indicators.attended + c.indicators.noShow < MIN_ATTENDANCE_SAMPLE) return null;
      const { attendancePct } = campanhaPace(c, now);
      return attendancePct !== null && attendancePct < ATTENDANCE_ALERT_PCT
        ? `Compareceram ${attendancePct}% de quem tinha horário até agora (abaixo de ${ATTENDANCE_ALERT_PCT}%). Vale reforçar os lembretes.`
        : null;
    },
  },
  {
    id: "no-agendas", tone: "info",
    check: (c) => (c.effectiveStatus === "ACTIVE" && c.indicators.totalAgendas === 0 ? "A campanha está ativa, mas não tem agendas vinculadas." : null),
  },
];

/** Alertas da campanha agora. Rascunho, encerrada e cancelada não geram alerta. */
export function campanhaAlerts(c: AlertCampaign, now: Date): CampanhaAlert[] {
  if (c.effectiveStatus === "DRAFT" || c.effectiveStatus === "ENDED" || c.effectiveStatus === "CANCELLED") return [];
  const clock = campanhaClock(c, now);
  return RULES.flatMap((r) => {
    const message = r.check(c, now, clock);
    return message ? [{ id: r.id, tone: r.tone, message, ...(r.title ? { title: r.title } : {}) }] : [];
  });
}
