import { z } from "zod";

/** Limites espelhados do back (módulo de notificações internas). O back continua sendo a autoridade. */
export const NOTIF_LIMITS = {
  delayMaxMs: 600_000,
  batchSize: { min: 1, max: 200 },
  maxPerHour: { min: 1, max: 5000 },
  subject: { min: 3, max: 150 },
  body: { min: 3, max: 5000 },
  csvLines: 2000,
  csvBytes: 200 * 1024,
} as const;

/** Canais de aviso (cada um tem seu módulo no back). */
export type NotifChannel = "email" | "whatsapp";

/** Limites por canal (o back continua sendo a autoridade). `subject` só existe no e-mail. */
export const CHANNEL_LIMITS = {
  email: { batchSize: NOTIF_LIMITS.batchSize, maxPerHour: NOTIF_LIMITS.maxPerHour, body: NOTIF_LIMITS.body, subject: NOTIF_LIMITS.subject },
  whatsapp: { batchSize: { min: 1, max: 100 }, maxPerHour: { min: 1, max: 2000 }, body: { min: 3, max: 1000 }, subject: null },
} as const;

/** Variáveis aceitas nos templates (variável desconhecida => 400 no back). */
export const TEMPLATE_VARIABLES = [
  { key: "tipoSanguineo", label: "Tipo sanguíneo", sample: "O-" },
  { key: "situacao", label: "Situação", sample: "Crítico" },
  { key: "quantidade", label: "Quantidade", sample: "12" },
  { key: "minimo", label: "Mínimo", sample: "30" },
  { key: "ideal", label: "Ideal", sample: "60" },
  { key: "detectadoEm", label: "Detectado em", sample: "17/12/2026 08:30" },
  { key: "nome", label: "Nome do destinatário", sample: "Maria Souza" },
] as const;

export const NotifConfigSchema = z.object({
  enabled: z.boolean(),
  delayMinMs: z.number(),
  delayMaxMs: z.number(),
  batchSize: z.number(),
  maxPerHour: z.number(),
  windowStart: z.string(),
  windowEnd: z.string(),
  timezone: z.string(),
  subject: z.string(),
  body: z.string(),
  updatedAt: z.string().nullable().optional(),
});
export type NotifConfig = z.infer<typeof NotifConfigSchema>;
export type NotifConfigInput = Omit<NotifConfig, "updatedAt">;

export const RecipientSchema = z.object({
  id: z.number(),
  email: z.string(),
  nome: z.string().nullable().optional(),
  source: z.string(),
  optOut: z.boolean(),
  createdAt: z.string().nullable().optional(),
});
export type Recipient = z.infer<typeof RecipientSchema>;

const pageOf = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), page: z.number(), pageSize: z.number(), total: z.number() });

/** WhatsApp: o back devolve o telefone só com dígitos e DDI 55. */
export const WaRecipientSchema = RecipientSchema.omit({ email: true }).extend({ telefone: z.string() });
export type WaRecipient = z.infer<typeof WaRecipientSchema>;
export const WaRecipientPageSchema = pageOf(WaRecipientSchema);
export const WaConfigSchema = NotifConfigSchema.omit({ subject: true });
/** Por que o job automático NÃO convocaria agora (sem agenda / agenda que deixou de ser convocável). */
export const BloqueioConvocacaoAutoSchema = z.enum(["AGENDA_AUSENTE", "AGENDA_INDISPONIVEL"]);
export type BloqueioConvocacaoAuto = z.infer<typeof BloqueioConvocacaoAutoSchema>;

/** Quem a convocação automática chama: só o tipo sanguíneo em falta, ou todos os tipos compatíveis (o mesmo tipo vai na frente). */
export const TipoAlvoSchema = z.enum(["EXATO", "COMPATIVEIS"]);
export type TipoAlvo = z.infer<typeof TipoAlvoSchema>;

/** Limites dos parâmetros da fila (os mesmos do back). */
export const CONVOCACAO_MAX_DESTINATARIOS = 500;
export const CONVOCACAO_COOLDOWN_MAX_DIAS = 365;

/**
 * Convocação automática de doadores (WhatsApp): chave + DDD que vai primeiro na fila ("" = sem prioridade) + a agenda do link da
 * resposta SIM + parâmetros da fila (tipo chamado, prioridade por frequência/recência, teto por convocação, cooldown; `cooldownDias`
 * null = o do servidor). `agendasElegiveis` = agendas convocáveis agora (o select da tela, já no GET: sem chamada extra).
 * Os parâmetros da fila têm padrão para tolerar um back que ainda não os devolve.
 */
export const ConvocacaoAutoSchema = z.object({
  enabled: z.boolean(),
  dddPrioritario: z.string(),
  agendaId: z.number().int().nullable(),
  tipoAlvo: TipoAlvoSchema.default("EXATO"),
  priorizarFrequencia: z.boolean().default(true),
  priorizarRecencia: z.boolean().default(true),
  maxDestinatarios: z.number().int().default(CONVOCACAO_MAX_DESTINATARIOS),
  cooldownDias: z.number().int().nullable().default(null),
  agenda: z.object({ id: z.number().int(), name: z.string(), slug: z.string(), status: z.string() }).nullable(),
  bloqueio: BloqueioConvocacaoAutoSchema.nullable(),
  agendasElegiveis: z.array(z.object({ id: z.number().int(), name: z.string() })),
  updatedAt: z.string().nullable(),
  whatsappConfigured: z.boolean(),
});
export type ConvocacaoAuto = z.infer<typeof ConvocacaoAutoSchema>;
export type ConvocacaoAutoInput = Pick<
  ConvocacaoAuto,
  "enabled" | "dddPrioritario" | "agendaId" | "tipoAlvo" | "priorizarFrequencia" | "priorizarRecencia" | "maxDestinatarios" | "cooldownDias"
>;

export const WaStatusSchema = z.object({ configured: z.boolean() });

export const RecipientPageSchema = pageOf(RecipientSchema);
export type RecipientPage = z.infer<typeof RecipientPageSchema>;

export const ImportSummarySchema = z.object({
  accepted: z.number(),
  duplicates: z.number(),
  rejected: z.number(),
});
export type ImportSummary = z.infer<typeof ImportSummarySchema>;

export const CsvRejectReasonSchema = z.enum(["INVALID_EMAIL", "INVALID_PHONE", "TOO_MANY_ROWS"]);
export type CsvRejectReason = z.infer<typeof CsvRejectReasonSchema>;

export const CsvImportSchema = z.object({
  modo: z.enum(["previa", "confirmar"]),
  accepted: z.number(),
  duplicates: z.object({ lines: z.array(z.number()), alreadyRegistered: z.number() }),
  rejected: z.array(z.object({ line: z.number(), reason: CsvRejectReasonSchema })),
  totalLines: z.number(),
  gravado: z.boolean(),
});
export type CsvImportResult = z.infer<typeof CsvImportSchema>;

export const RecipientUpdateSchema = z.object({ id: z.number(), optOut: z.boolean(), nome: z.string().nullable().optional() });

/** Destinatário a cadastrar (nome opcional: o e-mail abre com "Olá, <nome>!"). */
export interface RecipientEntry { email: string; nome?: string }
export const NOME_MAX = 120;
export const SuccessSchema = z.object({ success: z.boolean() });
export const TestSentSchema = z.object({ sent: z.boolean() });

export const HISTORY_STATUSES = ["PENDING", "SENDING", "SENT", "FAILED"] as const;
export type HistoryStatus = (typeof HISTORY_STATUSES)[number];

export const HistoryItemSchema = z.object({
  id: z.number(),
  kind: z.string(),
  status: z.enum(HISTORY_STATUSES),
  to: z.string(),
  attempts: z.number(),
  lastError: z.string().nullable().optional(),
  nextAttemptAt: z.string().nullable().optional(),
  sentAt: z.string().nullable().optional(),
  createdAt: z.string().nullable().optional(),
});
export type HistoryItem = z.infer<typeof HistoryItemSchema>;
export const HistoryPageSchema = pageOf(HistoryItemSchema);
export type HistoryPage = z.infer<typeof HistoryPageSchema>;

export const ResendResultSchema = z.object({ id: z.number(), status: z.literal("PENDING") });
