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
      line: z.string(),
      attended: z.number(),
      avgServiceMin: z.number().nullable(),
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

export const liveService = {
  /** Foto ao vivo do dia (todas as unidades quando `unitId` é omitido). Valida o contrato. */
  get: async (unitId?: number): Promise<LiveDashboard> => {
    const raw = await apiClient<unknown>(`/api/live${unitId ? `?unitId=${unitId}` : ""}`);
    const parsed = LiveDashboardSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Resposta inválida do painel ao vivo");
    return parsed.data;
  },
};
