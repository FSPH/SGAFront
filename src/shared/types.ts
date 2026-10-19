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
});

export type PriorityType = z.infer<typeof PriorityTypeSchema>;

export const TicketSchema = z.object({
  id: z.number(),
  ticket_number: z.string(),
  service_id: z.number(),
  unit_id: z.number(),
  is_priority: z.number(),
  priority_type: z.string().nullable(),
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
