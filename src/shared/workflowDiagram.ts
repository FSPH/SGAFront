/** Contrato do diagrama de um fluxo de atendimento (GET /api/admin/workflows/:id/diagram). */
import { z } from "zod";

export const DIAGRAM_PERIODS = [
  { value: "today", label: "Hoje" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
] as const;
export type DiagramPeriod = (typeof DIAGRAM_PERIODS)[number]["value"];

const num = z.number().nullable();
export const DiagramStepSchema = z.object({
  order: z.number(), name: z.string(), rooms: z.array(z.string()),
  waitAvgMin: num, waitP90Min: num, serviceAvgMin: num,
  queue: z.number(), serving: z.number(),
  exited: z.number(), exitReasons: z.array(z.object({ reason: z.string(), count: z.number() })),
  absent: z.number(), bottleneck: z.boolean(),
});
export const WorkflowDiagramSchema = z.object({
  workflowId: z.number(), name: z.string(), serviceName: z.string().nullable(), period: z.enum(["today", "week", "month"]),
  from: z.string(), to: z.string(), truncated: z.boolean(),
  entries: z.number(), concluded: z.number(), exitedBefore: z.number(), absent: z.number(), inProgress: z.number(), avgTotalMin: num,
  steps: z.array(DiagramStepSchema),
});
export type WorkflowDiagram = z.infer<typeof WorkflowDiagramSchema>;
export type DiagramStep = z.infer<typeof DiagramStepSchema>;
