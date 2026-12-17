import { z } from "zod";
import { apiClient } from "@/lib/apiClient";

const level = z.enum(["ok", "perto", "acima"]);

export const LiveDashboardSchema = z.object({
  generatedAt: z.string(),
  kpis: z.object({
    waiting: z.number(),
    waitingPriority: z.number(),
    inService: z.number(),
    calledNow: z.number(),
    avgWaitMin: z.number(),
    targetMin: z.number().nullable(),
    maxWait: z
      .object({ minutes: z.number(), ticketNumber: z.string(), serviceName: z.string(), aboveTarget: z.boolean() })
      .nullable(),
    finished: z.number(),
    finishedPct: z.number().nullable(),
    absent: z.number(),
    absentLastHour: z.number(),
  }),
  stages: z.array(
    z.object({
      serviceId: z.number(),
      name: z.string(),
      waiting: z.number(),
      inService: z.number(),
      avgWaitMin: z.number(),
      maxWaitMin: z.number(),
      roomsOpen: z.number(),
      roomsTotal: z.number(),
      level,
    }),
  ),
  rooms: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      state: z.enum(["at", "livre", "pausa", "fech"]),
      line: z.string()
    }),
  ),
  alerts: z.array(
    z.object({ kind: z.enum(["crit", "aviso", "info"]), title: z.string(), text: z.string(), target: z.enum(["fila", "salas", "agendados"]) }),
  ),
  rhythm: z.object({
    emitted: z.number(),
    finished: z.number(),
    withinTargetPct: z.number().nullable(),
    series: z.array(z.object({ at: z.string(), emitted: z.number(), finished: z.number() })),
  }),
});

export type LiveDashboard = z.infer<typeof LiveDashboardSchema>;

export const ROOM_REPORT_PERIODS = ["today", "week", "month", "custom"] as const;
export type RoomReportPeriod = (typeof ROOM_REPORT_PERIODS)[number];

export const RoomReportSchema = z.object({
  period: z.enum(ROOM_REPORT_PERIODS),
  from: z.string(),
  to: z.string(),
  rows: z.array(
    z.object({
      roomId: z.number(),
      name: z.string(),
      stage: z.string(),
      attended: z.number(),
      avgServiceMin: z.number().nullable(),
      absent: z.number(),
      cancelled: z.number(),
      operators: z.array(z.string()),
    }),
  ),
  operatorRows: z.array(z.object({
    operatorId: z.number(),
    operatorName: z.string(),
    roomId: z.number(),
    roomName: z.string(),
    stage: z.string(),
    attended: z.number(),
    cancelled: z.number(),
    absent: z.number(),
    avgServiceMin: z.number().nullable(),
    avgCallToStartMin: z.number().nullable(),
  })).default([]),
  total: z.object({ attended: z.number(), avgServiceMin: z.number().nullable(), absent: z.number(), cancelled: z.number() }),
});

export type RoomReport = z.infer<typeof RoomReportSchema>;

export interface RoomReportQuery {
  period: RoomReportPeriod;
  unitId?: number;
  /** Restringe a um serviço (etapa); omitido = todos. */
  serviceId?: number;
  /** AAAA-MM-DD, só no período personalizado. */
  from?: string;
  to?: string;
}

export const liveService = {
  /** Foto ao vivo do dia (todas as unidades quando `unitId` é omitido). Valida o contrato. */
  get: async (unitId?: number, serviceId?: number): Promise<LiveDashboard> => {
    const q = new URLSearchParams();
    if (unitId) q.set("unitId", String(unitId));
    if (serviceId) q.set("serviceId", String(serviceId));
    const qs = q.toString();
    const raw = await apiClient<unknown>(`/api/live${qs ? `?${qs}` : ""}`);
    const parsed = LiveDashboardSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Resposta inválida do painel ao vivo");
    return parsed.data;
  },

  /** Atendimentos por sala num período (hoje, semana, mês ou intervalo livre). */
  rooms: async ({ period, unitId, serviceId, from, to }: RoomReportQuery): Promise<RoomReport> => {
    const q = new URLSearchParams({ period });
    if (unitId) q.set("unitId", String(unitId));
    if (serviceId) q.set("serviceId", String(serviceId));
    if (period === "custom" && from && to) {
      q.set("from", from);
      q.set("to", to);
    }
    const raw = await apiClient<unknown>(`/api/live/rooms?${q.toString()}`);
    const parsed = RoomReportSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Resposta inválida do relatório por sala");
    return parsed.data;
  },
};
