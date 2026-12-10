import { z } from "zod";
import { validateCNPJ, validatePhone } from "./validationUtils";

export const UnitSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(3, "O nome deve ter pelo menos 3 caracteres"),
  cnpj: z
    .string()
    .refine((v) => !v || validateCNPJ(v), "CNPJ inválido")
    .nullable()
    .optional(),
  address: z.string().min(5, "Endereço muito curto").nullable().optional(),
  phone: z
    .string()
    .refine((v) => !v || validatePhone(v), "Telefone inválido")
    .nullable()
    .optional(),
  description: z.string().nullable().optional(),
  logo_url: z.string().nullable().optional(),
  is_active: z.number().optional(),
});

export type Unit = z.infer<typeof UnitSchema>;

export const ServiceSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(3, "Nome do serviço muito curto"),
  prefix: z
    .string()
    .min(1, "Prefixo obrigatório")
    .max(3, "Prefixo muito longo (máx 3)"),
  color: z
    .string()
    .regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "Cor hexadecimal inválida"),
  sla_minutes: z.number().min(1, "SLA deve ser de pelo menos 1 minuto"),
  priority_criteria: z.string().nullable(),
  unit_id: z.number().nullable(),
  allow_normal: z.boolean().default(true),
  is_active: z.number().optional(),
});

export type Service = z.infer<typeof ServiceSchema>;

export const OccupantSchema = z.object({
  operator_id: z.number(),
  operator_name: z.string().nullable().optional(),
  claimed_at: z.string().nullable().optional(),
  last_seen_at: z.string().nullable().optional(),
  idle: z.boolean().optional(),
  connected: z.boolean().optional(),
  online: z.boolean().optional(),
  active: z.boolean().optional(),
});

export type Occupant = z.infer<typeof OccupantSchema>;

export const RoomSchema = z.object({
  id: z.number().optional(),
  unit_id: z.number(),
  name: z.string().min(2, "Identificação da sala/guichê muito curta"),
  room_type: z.string(),
  max_capacity: z.number().min(1, "Capacidade deve ser positiva"),
  // Efetivo (override da sala ou padrão global). No formulário admin, null = usar padrão global.
  max_operators: z.number().int("Informe um número inteiro").min(1, "Mínimo de 1 operador").nullable().optional(),
  max_operators_override: z.number().nullable().optional(),
  is_active: z.number().optional(),
  can_finalize: z.number().optional(),
  priority_alternation_count: z.number().min(0, "A alternância deve ser 0 ou maior").optional(),
  services: z.array(z.any()).optional(),
  is_occupied: z.number().optional(),
  operator_id: z.number().nullable().optional(),
  occupants: z.array(OccupantSchema).optional(),
  occupants_active: z.number().optional(),
  occupied_count: z.number().optional(),
  active_ticket: z.object({
    status: z.string(),
    service_name: z.string().optional(),
    ticket_number: z.string().optional(),
  }).nullable().optional(),
});

export type Room = z.infer<typeof RoomSchema>;

export const SystemSettingsSchema = z.object({
  default_max_operators: z.number(),
  occupancy_timeout_s: z.number(),
  idle_timeout_s: z.number(),
  idle_warning_s: z.number(),
  heartbeat_interval_s: z.number().optional(),
  updated_at: z.string().nullable().optional(),
});

export type SystemSettings = z.infer<typeof SystemSettingsSchema>;

/** Parâmetros de ocupação devolvidos a cada heartbeat. */
export interface OccupancySettings {
  idle_timeout_s: number;
  idle_warning_s: number;
  heartbeat_interval_s: number;
}

export type HeartbeatReason = "ok" | "released" | "expired" | "inactive" | "full";

export interface HeartbeatResponse {
  success: boolean;
  occupant: boolean;
  reason: HeartbeatReason;
  server_time?: string;
  settings?: OccupancySettings;
}

export const PriorityTypeSchema = z.object({
  id: z.number().optional(),
  name: z.string(),
  description: z.string(),
  emoji: z.string(),
  code: z.string(),
  is_active: z.number().optional(),
  display_order: z.number().optional(),
  priority_level: z.number().optional(),
  /** Nome do ícone Lucide mostrado no totem (null/ausente = usa o emoji). */
  icon: z.string().nullable().optional(),
});

export type PriorityType = z.infer<typeof PriorityTypeSchema>;

// Histórico de senhas: resumo de rastreabilidade (declarado antes do TicketSchema que o referencia)
export const OperatorRefSchema = z.object({ id: z.number(), name: z.string() });
export type OperatorRef = z.infer<typeof OperatorRefSchema>;

export const TicketSummaryDTOSchema = z.object({
  source: z.enum(["events", "legacy"]),
  started_by: OperatorRefSchema.nullable(),
  finished_by: OperatorRefSchema.nullable(),
  total_wait_min: z.number().nullable(),
  total_service_min: z.number().nullable(),
  total_paused_min: z.number().nullable(),
  total_elapsed_min: z.number().nullable(),
  recalls: z.number(),
  transfers: z.number(),
  /** Quantidade de etapas percorridas (0 em senhas legadas). */
  steps: z.number(),
  incomplete: z.boolean(),
});
export type TicketSummaryDTO = z.infer<typeof TicketSummaryDTOSchema>;

export const TicketSchema = z.object({
  id: z.number(),
  ticket_number: z.string(),
  service_id: z.number(),
  unit_id: z.number(),
  is_priority: z.number(),
  priority_type: z.string().nullable(),
  /** Nome legível do tipo de prioridade (catálogo; null em senha normal). Painéis Display/Operador. */
  priority_name: z.string().nullable().optional(),
  priority_emoji: z.string().nullable().optional(),
  priority_icon: z.string().nullable().optional(),
  status: z.string(),
  called_at: z.string().nullable(),
  started_at: z.string().nullable(),
  paused_at: z.string().nullable(),
  finished_at: z.string().nullable(),
  room_id: z.number().nullable(),
  operator_id: z.number().nullable(),
  notes: z.string().nullable(),
  rating: z.number().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  service_name: z.string().optional(),
  color: z.string().nullable().optional(),
  prefix: z.string().optional(),
  room_name: z.string().nullable().optional(),
  room_type: z.string().nullable().optional(),
  priority_criteria: z.string().nullable().optional(),
  unit_name: z.string().nullable().optional(),
  customer_name: z.string().nullable().optional(),
  /** Resumo de rastreabilidade (GET /api/admin/tickets); ausente em outros endpoints. */
  summary: TicketSummaryDTOSchema.nullable().optional(),
});

export type Ticket = z.infer<typeof TicketSchema>;

export const StatsSchema = z.object({
  total_tickets: z.number(),
  waiting: z.number(),
  in_service: z.number(),
  finished_today: z.number(),
  lost_today: z.number(),
  avg_wait_time: z.number(),
  avg_service_time: z.number(),
});

export type Stats = z.infer<typeof StatsSchema>;

export const PerformanceDataSchema = z.object({
  label: z.string(),
  total: z.number(),
  finished: z.number(),
  lost: z.number(),
});

export type PerformanceData = z.infer<typeof PerformanceDataSchema>;

export const WorkflowStepSchema = z.object({
  id: z.number().optional(),
  name: z.string(),
  step_order: z.number(),
  is_optional: z.number(),
  /** Prioridades seguidas antes de 1 normal nesta etapa (0 = desligada); null = etapa antiga, vale o valor da sala. */
  priority_alternation_count: z.number().nullable().optional(),
  room_ids: z.array(z.number()).optional(),
  rooms: z.array(z.any()).optional(),
});

export type WorkflowStep = z.infer<typeof WorkflowStepSchema>;

export const WorkflowSchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string(),
  is_active: z.number(),
  service_id: z.number().nullable(),
  service_name: z.string().optional(),
  service_color: z.string().optional(),
  steps: z.array(WorkflowStepSchema).optional(),
});

export type Workflow = z.infer<typeof WorkflowSchema>;

export const TicketRequestSchema = z.object({
  service_id: z.number(),
  unit_id: z.number(),
  is_priority: z.boolean(),
  priority_type: z.string().optional(),
  totem_id: z.number().optional(),
  customer_name: z.string().min(3, "Nome muito curto").optional().nullable(),
  customer_cpf: z.string().optional().nullable(),
});

export type CreateTicketRequest = z.infer<typeof TicketRequestSchema>;

export interface DisplayState {
  currentCall?: Ticket;
  lastCalls: Ticket[];
  nextCalls: Ticket[];
  history?: Ticket[];
  recent?: Ticket[];
  unitLogo?: string;
  media: {
    type: "youtube" | "video" | "image" | "mixed" | string;
    url: string;
    videoPlaylist?: string[];
    youtubeLoop?: boolean;
    playMediaAudio?: boolean;
  };
}

export type TicketType = Ticket;

// ---------------------------------------------------------------------------
// Analytics (contrato: ANALYTICS_SPEC "Contrato de API")
// ---------------------------------------------------------------------------
export const AnalyticsMetaSchema = z.object({
  timezone: z.string(),
  period: z.object({ from: z.string(), to: z.string() }),
  previousPeriod: z.object({ from: z.string(), to: z.string() }).nullable().optional(),
  cohort: z.string().optional(),
  source: z.enum(["events", "tickets", "mixed"]),
  eventsSince: z.string().nullable().optional(),
  generatedAt: z.string().optional(),
  filtersApplied: z.record(z.string(), z.unknown()).optional(),
  discarded: z.object({ negative: z.number(), nullValues: z.number() }).optional(),
  excludedMultiStep: z.number().optional(),
  truncated: z.boolean().optional(),
});
export type AnalyticsMeta = z.infer<typeof AnalyticsMetaSchema>;

export const KpiSchema = z.object({
  key: z.string(),
  label: z.string(),
  unit: z.enum(["min", "count", "pct", "ratio", "none"]),
  value: z.number().nullable(),
  status: z.enum(["ok", "sem_dados", "indisponivel"]),
  reason: z.string().nullable().optional(),
  previous: z.number().nullable().optional(),
  variationPct: z.number().nullable().optional(),
  polarity: z.enum(["lower_better", "higher_better", "neutral"]),
  formula: z.string(),
  sampleSize: z.number().nullable().optional(),
  source: z.string().nullable().optional(),
});
export type Kpi = z.infer<typeof KpiSchema>;

export const KpisResponseSchema = z.object({ meta: AnalyticsMetaSchema, kpis: z.array(KpiSchema) });
export type KpisResponse = z.infer<typeof KpisResponseSchema>;

const nullableNum = z.number().nullable();
export const TimeseriesPointSchema = z.object({
  bucket: z.string(),
  label: z.string(),
  issued: z.number(),
  finished: z.number(),
  absent: z.number(),
  cancelled: z.number(),
  lost: z.number(),
  waitAvg: nullableNum,
  waitMedian: nullableNum,
  waitP90: nullableNum,
  serviceAvg: nullableNum,
  slaWithinPct: nullableNum,
});
export type TimeseriesPoint = z.infer<typeof TimeseriesPointSchema>;

export const TimeseriesResponseSchema = z.object({
  meta: AnalyticsMetaSchema,
  granularity: z.enum(["day", "week", "month"]),
  points: z.array(TimeseriesPointSchema),
  previousPoints: z.array(TimeseriesPointSchema).optional(),
});
export type TimeseriesResponse = z.infer<typeof TimeseriesResponseSchema>;

export const DemandResponseSchema = z.object({
  meta: AnalyticsMetaSchema,
  metric: z.enum(["issued", "called", "finished"]),
  cells: z.array(z.object({ dow: z.number(), hour: z.number(), count: z.number() })),
  max: z.number(),
  totalsByHour: z.array(z.number()),
  totalsByDow: z.array(z.number()),
  avgByDow: z.array(z.number().nullable()).optional(),
  peak: z.object({ dow: z.number(), hour: z.number(), count: z.number() }).nullable().optional(),
  arrivalsVsServed: z
    .array(z.object({ hour: z.number(), issued: z.number(), finished: z.number() }))
    .optional(),
});
export type DemandResponse = z.infer<typeof DemandResponseSchema>;

export const SlaWorstItemSchema = z.object({
  ticketId: z.number(),
  ticketNumber: z.string(),
  serviceName: z.string().nullable().optional(),
  isPriority: z.boolean().optional(),
  createdAt: z.string(),
  calledAt: z.string().nullable().optional(),
  waitMinutes: z.number(),
  targetMinutes: z.number(),
  excessMinutes: z.number(),
  /** PII: nome do cliente, só para a tela admin (nunca no CSV). Renderizar como texto. */
  customerName: z.string().nullable().optional(),
});
export type SlaWorstItem = z.infer<typeof SlaWorstItemSchema>;

const SlaGroupSchema = z
  .object({
    id: z.number().optional(),
    serviceId: z.number().optional(),
    unitId: z.number().optional(),
    name: z.string().optional(),
    evaluated: z.number().optional(),
    within: z.number().optional(),
    breached: z.number().optional(),
    withinPct: nullableNum.optional(),
  })
  .passthrough();
export type SlaGroup = z.infer<typeof SlaGroupSchema>;

export const SlaResponseSchema = z.object({
  meta: AnalyticsMetaSchema,
  summary: z.object({
    evaluated: z.number(),
    within: z.number(),
    breached: z.number(),
    withoutTarget: z.number(),
    notCalled: z.number().optional(),
    withinPct: nullableNum,
    waitingBeyondTarget: z.number().optional(),
    excludedMultiStep: z.number().optional(),
  }),
  byService: z.array(SlaGroupSchema),
  byUnit: z.array(SlaGroupSchema),
  evolution: z.array(z.object({ bucket: z.string(), label: z.string().optional(), withinPct: nullableNum })).optional(),
  distribution: z.array(z.object({ bucket: z.string(), count: z.number() })).optional(),
  worst: z.object({
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    items: z.array(SlaWorstItemSchema),
  }),
});
export type SlaResponse = z.infer<typeof SlaResponseSchema>;

export const StatSchema = z.object({
  count: z.number(),
  avg: nullableNum,
  median: nullableNum,
  p90: nullableNum,
  lowSample: z.boolean(),
});
export type Stat = z.infer<typeof StatSchema>;

const TimingDiscardedSchema = z.object({ negative: z.number(), outlier: z.number() });

export const SlaStepSchema = z.object({
  workflowId: z.number().nullable(),
  workflowName: z.string(),
  stepOrder: z.number(),
  stepName: z.string(),
  samples: z.number(),
  avg: nullableNum,
  median: nullableNum,
  p90: nullableNum,
  lowSample: z.boolean(),
  slowest: z.boolean(),
});
export type SlaStep = z.infer<typeof SlaStepSchema>;

export const SlaStepsResponseSchema = z.object({
  meta: AnalyticsMetaSchema,
  steps: z.array(SlaStepSchema),
  incompleteTickets: z.number(),
  discarded: TimingDiscardedSchema,
});
export type SlaStepsResponse = z.infer<typeof SlaStepsResponseSchema>;

const CountedSchema = z.object({ id: z.number(), name: z.string(), count: z.number() });

export const SlaOperatorSchema = z.object({
  operatorId: z.number(),
  name: z.string(),
  response: StatSchema,
  service: StatSchema,
  /** Atividade do período (ausentes em respostas de servidores antigos). */
  calls: z.number().optional(),
  absent: z.number().optional(),
  cancelled: z.number().optional(),
  pauses: z.number().optional(),
  pausedMinutes: z.number().optional(),
  byService: z.array(CountedSchema).optional(),
  byRoom: z.array(CountedSchema).optional(),
});
export type SlaOperator = z.infer<typeof SlaOperatorSchema>;

export const SlaOperatorsResponseSchema = z.object({
  meta: AnalyticsMetaSchema,
  operators: z.array(SlaOperatorSchema),
  incompleteTickets: z.number(),
  discarded: TimingDiscardedSchema,
});
export type SlaOperatorsResponse = z.infer<typeof SlaOperatorsResponseSchema>;

export const AnalyticsTargetsSchema = z.object({
  timezone: z.string(),
  defaultWaitMinutes: z.number().nullable(),
  services: z.array(z.object({ serviceId: z.number(), name: z.string(), slaMinutes: z.number().nullable().optional() })),
  overrides: z.array(
    z.object({
      serviceId: z.number().nullable().optional(),
      unitId: z.number().nullable().optional(),
      priority: z.string().nullable().optional(),
      waitMinutes: z.number(),
    })
  ),
});
export type AnalyticsTargets = z.infer<typeof AnalyticsTargetsSchema>;

// ---------------------------------------------------------------------------
// Histórico de senhas: rastreabilidade (GET /admin/tickets summary e /admin/tickets/:id/timeline)
// ---------------------------------------------------------------------------
export const TimelineEventDTOSchema = z.object({
  id: z.number(),
  event_type: z.string(),
  occurred_at: z.string(),
  step: z.number().nullable(),
  step_name: z.string().nullable(),
  room_id: z.number().nullable(),
  room_name: z.string().nullable(),
  operator: OperatorRefSchema.nullable(),
  from_status: z.string().nullable(),
  to_status: z.string().nullable(),
  reason: z.string().nullable(),
  elapsed_since_prev_min: z.number().nullable(),
});
export type TimelineEventDTO = z.infer<typeof TimelineEventDTOSchema>;

export const StepSegmentDTOSchema = z.object({
  step: z.number(),
  step_name: z.string(),
  entered_at: z.string().nullable(),
  called_at: z.string().nullable(),
  started_at: z.string().nullable(),
  ended_at: z.string().nullable(),
  start_operator: OperatorRefSchema.nullable(),
  end_operator: OperatorRefSchema.nullable(),
  room_name: z.string().nullable(),
  wait_min: z.number().nullable(),
  response_min: z.number().nullable(),
  paused_min: z.number().nullable(),
  gross_service_min: z.number().nullable(),
  net_service_min: z.number().nullable(),
  recalls: z.number(),
  anomalous: z.boolean(),
});
export type StepSegmentDTO = z.infer<typeof StepSegmentDTOSchema>;

export const TicketTimelineDTOSchema = z.object({
  ticket_id: z.number(),
  summary: TicketSummaryDTOSchema,
  steps: z.array(StepSegmentDTOSchema),
  events: z.array(TimelineEventDTOSchema),
});
export type TicketTimelineDTO = z.infer<typeof TicketTimelineDTOSchema>;

// ---------------------------------------------------------------------------
// Movimentação de etapa pelo admin (GET /admin/tickets/active e POST /admin/tickets/:id/move)
// ---------------------------------------------------------------------------
export const MOVE_REASON_MIN = 5;
export const MOVE_REASON_MAX = 120;

export const StepRefSchema = z.object({ step: z.number(), name: z.string() });
export type StepRef = z.infer<typeof StepRefSchema>;

/** Senha ativa do dia (sem customer_name/notes: dados pessoais ficam fora desta tela). */
export const ActiveTicketDTOSchema = z.object({
  id: z.number(),
  ticket_number: z.string(),
  status: z.string(),
  service_id: z.number(),
  service_name: z.string(),
  color: z.string().nullable(),
  unit_id: z.number(),
  room_id: z.number().nullable(),
  room_name: z.string().nullable(),
  operator_id: z.number().nullable(),
  operator_name: z.string().nullable(),
  workflow_id: z.number().nullable(),
  workflow_name: z.string().nullable(),
  current_step: z.number().nullable(),
  current_step_name: z.string().nullable(),
  prev_step: StepRefSchema.nullable(),
  next_step: StepRefSchema.nullable(),
  is_priority: z.number(),
  priority_type: z.string().nullable(),
  created_at: z.string().nullable(),
  called_at: z.string().nullable(),
  started_at: z.string().nullable(),
  paused_at: z.string().nullable(),
});
export type ActiveTicketDTO = z.infer<typeof ActiveTicketDTOSchema>;

export const MoveTicketRequestSchema = z.object({
  direction: z.enum(["forward", "back"]),
  from_step: z.number().int(),
  /** Motivo livre curto; NUNCA dados pessoais. */
  reason: z.string().trim().min(MOVE_REASON_MIN).max(MOVE_REASON_MAX),
});
export type MoveTicketRequest = z.infer<typeof MoveTicketRequestSchema>;

export const MoveTicketResponseSchema = z.object({
  success: z.literal(true),
  ticket_id: z.number(),
  from_step: z.number(),
  to_step: z.number(),
  to_step_name: z.string(),
  from_status: z.string(),
  to_status: z.literal("waiting"),
});
export type MoveTicketResponse = z.infer<typeof MoveTicketResponseSchema>;
