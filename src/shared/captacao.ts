// Contratos do módulo Captação no front (admin). Espelho de SGABack/src/shared/captacao.ts:
// domínios fechados e limites são replicados aqui (o front não importa código do back) e as
// respostas são validadas com zod, como em shared/types.ts. Manter em sincronia com o back.
import { z } from "zod";

// ─── Domínios fechados ──────────────────────────────────────────────────────

export const AGENDA_STATUSES = ["DRAFT", "ACTIVE", "INACTIVE"] as const;
export const RULE_KINDS = ["WEEKLY", "DATE"] as const;
export const QUESTIONNAIRE_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const QUESTION_TYPES = ["BOOLEAN", "SINGLE_CHOICE", "MULTI_CHOICE", "NUMBER", "TEXT"] as const;
export const RULE_OPERATORS = ["EQ", "NEQ", "IN", "GT", "GTE", "LT", "LTE"] as const;
/**
 * O que acontece quando uma regra do questionário é atendida: INELIGIBLE recusa o agendamento (comportamento
 * histórico e padrão); ALERT deixa o agendamento seguir e gera um alerta para a equipe.
 */
export const RULE_ACTIONS = ["INELIGIBLE", "ALERT"] as const;
/**
 * PENDENTE_CONFIRMACAO: pedido do público que segura a vaga até o doador clicar no link do e-mail
 * (double opt-in) ou o prazo vencer (=> EXPIRADO, dados apagados pela varredura). AGENDADO: confirmado.
 */
export const APPOINTMENT_STATUSES = ["PENDENTE_CONFIRMACAO", "AGENDADO", "CANCELADO", "COMPARECEU", "FALTOU", "EXPIRADO"] as const;
export const ATTENDANCE_STATUSES = ["COMPARECEU", "FALTOU"] as const;
export const EMAIL_STATUSES = ["PENDING", "SENDING", "SENT", "FAILED", "SKIPPED"] as const;
/**
 * Campos do doador configuráveis por agenda. O nome é sempre obrigatório; o e-mail segue a política de e-mail
 * da agenda (donorEmailMode) e por isso não entra em requiredFields.
 */
export const CONFIGURABLE_DONOR_FIELDS = ["phone", "cpf", "birthDate"] as const;
export const FIELD_MODES = ["REQUIRED", "OPTIONAL"] as const;
/** Política de e-mail do doador por agenda (espelho de SGABack/src/shared/captacaoDelivery.ts). */
export const DONOR_EMAIL_MODES = ["REQUIRED", "OPTIONAL", "OFF"] as const;
export const CONFIRMATION_MODES = ["EMAIL_CONFIRM", "NOTIFY_ONLY"] as const;

export type AgendaStatus = (typeof AGENDA_STATUSES)[number];
export type RuleKind = (typeof RULE_KINDS)[number];
export type QuestionnaireStatus = (typeof QUESTIONNAIRE_STATUSES)[number];
export type QuestionType = (typeof QUESTION_TYPES)[number];
export type RuleOperator = (typeof RULE_OPERATORS)[number];
export type RuleAction = (typeof RULE_ACTIONS)[number];
export const DEFAULT_RULE_ACTION: RuleAction = "INELIGIBLE";
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export type ConfigurableDonorField = (typeof CONFIGURABLE_DONOR_FIELDS)[number];
export type FieldMode = (typeof FIELD_MODES)[number];
export type DonorEmailMode = (typeof DONOR_EMAIL_MODES)[number];
export type ConfirmationMode = (typeof CONFIRMATION_MODES)[number];
export type DeliveryPolicy = { donorEmailMode: DonorEmailMode; confirmationMode: ConfirmationMode };

/** Comportamento histórico (agendas existentes): e-mail obrigatório + confirmação por e-mail. */
export const DEFAULT_DELIVERY_POLICY: DeliveryPolicy = { donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" };

/** Operadores aceitos por tipo de pergunta (mesma tabela do back). */
export const OPERATORS_BY_TYPE: Record<QuestionType, readonly RuleOperator[]> = {
  BOOLEAN: ["EQ", "NEQ"],
  SINGLE_CHOICE: ["EQ", "NEQ", "IN"],
  MULTI_CHOICE: ["EQ", "NEQ", "IN"],
  NUMBER: ["EQ", "NEQ", "IN", "GT", "GTE", "LT", "LTE"],
  TEXT: ["EQ", "NEQ", "IN"],
};

export const CHOICE_TYPES: readonly QuestionType[] = ["SINGLE_CHOICE", "MULTI_CHOICE"];

export const LIMITS = {
  slotIntervalMinutes: { min: 5, max: 720 },
  maxAdvanceDays: { min: 1, max: 365 },
  minAdvanceMinutesMax: 60 * 24 * 60,
  availabilityRangeDays: 62,
  /** Máximo de dias por consulta de disponibilidade pública. */
  publicAvailabilityRangeDays: 31,
  /** Tamanho máximo de uma resposta de texto do questionário. */
  textAnswerMax: 500,
  questionsMax: 50,
  optionsMax: 30,
  rulesMax: 100,
  agendaRulesMax: 100,
  bloqueiosMax: 500,
  appointmentsPageMax: 100,
  /** Mínimo de caracteres do aviso de privacidade GLOBAL para haver agenda ACTIVE. */
  privacyNoticeMin: 200,
  /** Teto de cada texto de consentimento global (o back devolve o valor vigente em `limits.textMax`). */
  consentTextMax: 20000,
  /** Mínimo (após trim) dos consentimentos de saúde e do responsável quando preenchidos. */
  consentSecondaryMin: 20,
  /** Teto da referência da aprovação jurídica (ticket/data) enviada como `approvalRef`. */
  approvalRefMax: 200,
  /** Máximo de agendamentos devolvidos na busca por titular. */
  personSearchMax: 100,
  /** Faixa etária configurável por agenda. */
  age: { min: 0, max: 120 },
  /** Maioridade: abaixo dela o doador precisa da autorização do responsável. */
  adultAge: 18,
} as const;

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const KEY_RE = /^[a-z][a-z0-9_]{0,49}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// ─── Rótulos pt-BR ──────────────────────────────────────────────────────────

export const AGENDA_STATUS_LABEL: Record<AgendaStatus, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativa",
  INACTIVE: "Inativa",
};

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  BOOLEAN: "Sim / Não",
  SINGLE_CHOICE: "Escolha única",
  MULTI_CHOICE: "Múltipla escolha",
  NUMBER: "Número",
  TEXT: "Texto",
};

export const RULE_ACTION_LABEL: Record<RuleAction, string> = {
  INELIGIBLE: "Tornar inelegível",
  ALERT: "Gerar alerta",
};

export const OPERATOR_LABEL: Record<RuleOperator, string> = {
  EQ: "for igual a",
  NEQ: "for diferente de",
  IN: "for um destes",
  GT: "for maior que",
  GTE: "for maior ou igual a",
  LT: "for menor que",
  LTE: "for menor ou igual a",
};

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  PENDENTE_CONFIRMACAO: "Aguardando confirmação",
  AGENDADO: "Agendado",
  CANCELADO: "Cancelado",
  COMPARECEU: "Compareceu",
  FALTOU: "Faltou",
  EXPIRADO: "Expirado",
};

export const EMAIL_STATUS_LABEL: Record<EmailStatus, string> = {
  PENDING: "Na fila",
  SENDING: "Enviando",
  SENT: "Enviado",
  FAILED: "Falhou",
  SKIPPED: "Não enviado",
};

export const EMAIL_KIND_LABEL: Record<string, string> = {
  CONFIRMATION_REQUEST: "Pedido de confirmação (link)",
  CONFIRMATION: "Confirmação com instruções",
  CANCELLATION: "Cancelamento",
  DUPLICATE_ATTEMPT: "Aviso de nova tentativa com os dados do doador",
};

/** Motivo curto do SKIPPED (vai no selo). Sem código (back anterior) = mailer desativado. */
export const EMAIL_SKIP_REASON_LABEL: Record<string, string> = {
  MAILER_DISABLED: "SMTP desativado",
  RECIPIENT_CAP: "limite do destinatário",
  IP_CAP: "limite da rede",
};

/** Códigos de `lastError` gravados pelo back, em texto legível. Fora daqui é mensagem crua do SMTP. */
export const EMAIL_ERROR_LABEL: Record<string, string> = {
  MAILER_DISABLED: "Envio de e-mail não configurado (SMTP) no servidor.",
  RECIPIENT_CAP: "Limite diário de e-mails para este destinatário atingido.",
  IP_CAP: "Limite de e-mails por hora da rede de origem atingido.",
  CANCELLED: "Agendamento cancelado antes do envio; o link não vale mais.",
  CONFIRMED: "Pedido já confirmado pelo doador; o link não é mais necessário.",
  EXPIRED: "O link venceu (prazo de confirmação ou horário já passou).",
  RETENTION: "Dados apagados pela política de retenção.",
  STALE_SENDING: "Envio interrompido (o servidor parou durante o envio).",
};

/** FAILED com estes códigos já teve o corpo apagado no back: reenviar daria erro. */
export const EMAIL_NOT_RESENDABLE_ERRORS: readonly string[] = ["CANCELLED", "CONFIRMED", "EXPIRED", "RETENTION"];

export const DONOR_FIELD_LABEL: Record<ConfigurableDonorField, string> = {
  phone: "Telefone",
  cpf: "CPF",
  birthDate: "Data de nascimento",
};

export const DONOR_EMAIL_MODE_LABEL: Record<DonorEmailMode, string> = {
  REQUIRED: "Obrigatório",
  OPTIONAL: "Opcional",
  OFF: "Não coletar",
};

export const CONFIRMATION_MODE_LABEL: Record<ConfirmationMode, string> = {
  EMAIL_CONFIRM: "Confirmar por e-mail",
  NOTIFY_ONLY: "Só enviar instruções",
};

// ─── Respostas (validadas) ──────────────────────────────────────────────────

const dateish = z.string();

export const AgendaRegraSchema = z.object({
  id: z.number().optional(),
  kind: z.enum(RULE_KINDS),
  weekday: z.number().nullable().optional(),
  date: z.string().nullable().optional(),
  startTime: z.string(),
  endTime: z.string(),
  /** Obrigatório em toda regra: o intervalo de bloco vive só nas janelas. */
  slotIntervalMinutes: z.number(),
  slotCapacity: z.number().nullable().optional(),
  dailyCapacity: z.number().nullable().optional(),
});
export type AgendaRegra = z.infer<typeof AgendaRegraSchema>;

export const BloqueioSchema = z.object({
  id: z.number().optional(),
  date: z.string(),
  startTime: z.string().nullable().optional(),
  endTime: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
});
export type Bloqueio = z.infer<typeof BloqueioSchema>;

export const RequiredFieldsSchema = z.record(z.string(), z.enum(FIELD_MODES).optional());
export type RequiredFields = Partial<Record<ConfigurableDonorField, FieldMode>>;

export const AgendaSchema = z.object({
  id: z.number(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  unitId: z.number(),
  serviceId: z.number(),
  status: z.enum(AGENDA_STATUSES),
  timezone: z.string(),
  slotCapacity: z.number(),
  dailyCapacity: z.number().nullable(),
  minAdvanceMinutes: z.number(),
  maxAdvanceDays: z.number(),
  instructions: z.string().nullable(),
  requiredFields: RequiredFieldsSchema.nullable().catch({}),
  // Defaults: tolera um back anterior a estes campos durante o deploy (sem derrubar a tela inteira).
  minAge: z.number().nullable().default(null),
  maxAge: z.number().nullable().default(null),
  acceptsMinors: z.boolean().default(false),
  donorEmailMode: z.enum(DONOR_EMAIL_MODES).default("REQUIRED"),
  confirmationMode: z.enum(CONFIRMATION_MODES).default("EMAIL_CONFIRM"),
  /** Textos de e-mail personalizados (null = texto padrão do sistema). Default null tolera um back anterior. */
  confirmRequestSubject: z.string().nullable().default(null),
  confirmRequestBody: z.string().nullable().default(null),
  confirmedSubject: z.string().nullable().default(null),
  confirmedBody: z.string().nullable().default(null),
  /** Só no PUT, quando a política mudou: pedidos pendentes seguem válidos, a mudança vale para os novos. */
  deliveryPolicyChange: z.object({
    from: z.object({ donorEmailMode: z.enum(DONOR_EMAIL_MODES), confirmationMode: z.enum(CONFIRMATION_MODES) }),
    to: z.object({ donorEmailMode: z.enum(DONOR_EMAIL_MODES), confirmationMode: z.enum(CONFIRMATION_MODES) }),
    pendingConfirmations: z.number(),
  }).optional(),
  publishedQuestionnaireId: z.number().nullable(),
  /** Campanha de origem (null/ausente = agenda avulsa). Opcional: tolera um back anterior às campanhas. */
  campanhaId: z.number().nullable().optional(),
  createdAt: dateish.optional(),
  updatedAt: dateish.optional(),
  regras: z.array(AgendaRegraSchema).optional(),
  bloqueios: z.array(BloqueioSchema).optional(),
});
export type Agenda = z.infer<typeof AgendaSchema>;

export const PreviewSlotSchema = z.object({
  date: z.string(),
  time: z.string(),
  start: z.string(),
  end: z.string(),
  capacity: z.number(),
  booked: z.number(),
  remaining: z.number(),
});
export const PreviewDaySchema = z.object({
  date: z.string(),
  dailyCapacity: z.number().nullable(),
  dailyBooked: z.number(),
  slots: z.array(PreviewSlotSchema),
});
export const AgendaPreviewSchema = z.object({
  timezone: z.string(),
  from: z.string(),
  to: z.string(),
  days: z.array(PreviewDaySchema),
});
export type AgendaPreview = z.infer<typeof AgendaPreviewSchema>;
export type PreviewDay = z.infer<typeof PreviewDaySchema>;

const RuleValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.union([z.string(), z.number()]))]);
export type RuleValue = z.infer<typeof RuleValueSchema>;

export const OpcaoSchema = z.object({ value: z.string(), label: z.string() });
export type Opcao = z.infer<typeof OpcaoSchema>;

export const PerguntaSchema = z.object({
  key: z.string(),
  text: z.string(),
  helpText: z.string().nullable().optional(),
  type: z.enum(QUESTION_TYPES),
  required: z.boolean(),
  opcoes: z.array(OpcaoSchema),
});
export type Pergunta = z.infer<typeof PerguntaSchema>;

export const RegraInelegibilidadeSchema = z.object({
  perguntaKey: z.string().nullable(),
  operator: z.enum(RULE_OPERATORS),
  value: RuleValueSchema,
  description: z.string().nullable().optional(),
  /** Ausente nas regras antigas e em backends sem suporte: vale INELIGIBLE. */
  action: z.enum(RULE_ACTIONS).optional(),
});
export type RegraInelegibilidade = z.infer<typeof RegraInelegibilidadeSchema>;

export const QuestionarioSchema = z.object({
  id: z.number(),
  version: z.number(),
  status: z.enum(QUESTIONNAIRE_STATUSES),
  title: z.string().nullable(),
  publishedAt: z.string().nullable(),
  perguntas: z.array(PerguntaSchema),
  regras: z.array(RegraInelegibilidadeSchema),
});
export type Questionario = z.infer<typeof QuestionarioSchema>;

export const QuestionnaireStateSchema = z.object({
  draft: QuestionarioSchema.nullable(),
  published: QuestionarioSchema.nullable(),
  versions: z.array(
    z.object({ id: z.number(), version: z.number(), status: z.enum(QUESTIONNAIRE_STATUSES), publishedAt: z.string().nullable() })
  ),
});
export type QuestionnaireState = z.infer<typeof QuestionnaireStateSchema>;

export const AppointmentListItemSchema = z.object({
  id: z.number(),
  agendaId: z.number(),
  slotStart: z.string(),
  slotDate: z.string(),
  status: z.enum(APPOINTMENT_STATUSES),
  donorName: z.string().nullable(),
  donorEmail: z.string().nullable(),
  donorPhone: z.string().nullable(),
  /** Já mascarado pelo back. */
  donorCpf: z.string().nullable(),
  createdAt: z.string(),
  /** Prazo do double opt-in (só pendentes têm). */
  confirmExpiresAt: z.string().nullable().default(null),
  confirmedAt: z.string().nullable().default(null),
  cancelledAt: z.string().nullable(),
  anonymized: z.boolean(),
});
export type AppointmentListItem = z.infer<typeof AppointmentListItemSchema>;

export const AppointmentPageSchema = z.object({
  items: z.array(AppointmentListItemSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
});
export type AppointmentPage = z.infer<typeof AppointmentPageSchema>;

/**
 * Item de GET /agendamentos ("Agendados do dia"): a listagem por agenda SEM e-mail/telefone (o atendimento não os vê)
 * + a identificação da agenda e o fuso dela (o horário se exibe no fuso da agenda).
 */
export const AdminDayAppointmentItemSchema = AppointmentListItemSchema.omit({ donorEmail: true, donorPhone: true }).extend({
  agendaName: z.string(),
  agendaTimezone: z.string(),
  unitId: z.number(),
  serviceId: z.number(),
});
export type AdminDayAppointmentItem = z.infer<typeof AdminDayAppointmentItemSchema>;

export const AdminDayAppointmentPageSchema = z.object({
  items: z.array(AdminDayAppointmentItemSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
});
export type AdminDayAppointmentPage = z.infer<typeof AdminDayAppointmentPageSchema>;

/** Resumo do calendário mensal (GET /agendamentos/calendario/resumo): totais por dia e situação; dias vazios são omitidos. */
const StatusCount = z.number().optional();
export const CalendarDaySummarySchema = z.object({
  date: z.string(),
  total: z.number(),
  counts: z.object({
    AGENDADO: StatusCount, COMPARECEU: StatusCount, FALTOU: StatusCount,
    CANCELADO: StatusCount, PENDENTE_CONFIRMACAO: StatusCount, EXPIRADO: StatusCount,
  }),
});
export type CalendarDaySummary = z.infer<typeof CalendarDaySummarySchema>;

export const CalendarSummarySchema = z.object({ from: z.string(), to: z.string(), days: z.array(CalendarDaySummarySchema) });
export type CalendarSummary = z.infer<typeof CalendarSummarySchema>;

/** Itens do calendário semanal/diário (GET /agendamentos/calendario/itens); `truncated` = havia mais do que o limite. */
export const CalendarItemsSchema = z.object({
  from: z.string(),
  to: z.string(),
  items: z.array(AdminDayAppointmentItemSchema),
  truncated: z.boolean(),
});
export type CalendarItems = z.infer<typeof CalendarItemsSchema>;

export const AppointmentEmailSchema = z.object({
  id: z.number(),
  kind: z.string(),
  status: z.enum(EMAIL_STATUSES),
  attempts: z.number(),
  lastError: z.string().nullable(),
  nextAttemptAt: z.string().nullable(),
  sentAt: z.string().nullable(),
  createdAt: z.string(),
});
export type AppointmentEmail = z.infer<typeof AppointmentEmailSchema>;

export const AppointmentDetailSchema = AppointmentListItemSchema.extend({
  /** Completo no detalhe; a UI mascara por padrão. */
  donorCpf: z.string().nullable(),
  donorBirthDate: z.string().nullable(),
  consentVersion: z.string().nullable(),
  consentAt: z.string().nullable(),
  consentNoticeSha256: z.string().nullable().default(null),
  healthConsentAt: z.string().nullable().default(null),
  healthConsentSha256: z.string().nullable().default(null),
  guardianConsentAt: z.string().nullable().default(null),
  guardianConsentSha256: z.string().nullable().default(null),
  /** Outros agendamentos ativos futuros da mesma agenda vindos da mesma rede (sinal de abuso). */
  sameIpActive: z.number().default(0),
  questionarioVersion: z.number().nullable(),
  respostas: z.array(z.object({ key: z.string(), text: z.string(), type: z.string(), value: z.unknown() })),
  emails: z.array(AppointmentEmailSchema),
});
export type AppointmentDetail = z.infer<typeof AppointmentDetailSchema>;

/** POST /agendamentos/busca: agendamentos do titular em todas as agendas (sem anonimizados). */
export const PersonSearchResultSchema = z.object({
  items: z.array(AppointmentListItemSchema.extend({ agenda: z.object({ slug: z.string(), name: z.string() }) })),
  limit: z.number(),
});
export type PersonSearchResult = z.infer<typeof PersonSearchResultSchema>;
export type PersonSearchItem = PersonSearchResult["items"][number];

export const SameIpCancelSchema = z.object({ cancelled: z.number(), ids: z.array(z.number()) });
export type SameIpCancelResult = z.infer<typeof SameIpCancelSchema>;

// ─── Consentimento global (Admin > Configurações) ───────────────────────────

/** Os três textos do consentimento global (também as chaves de erro que o back cita ao recusar a ativação de uma agenda). */
export const CONSENT_FIELDS = ["privacyNotice", "healthConsentText", "guardianConsentText"] as const;

export const ConsentConfigSchema = z.object({
  /** "G-<n>" vigente; null = global ainda vazio (nenhuma agenda é oferecida). */
  consentVersion: z.string().nullable(),
  privacyNotice: z.string().nullable(),
  healthConsentText: z.string().nullable(),
  guardianConsentText: z.string().nullable(),
  updatedAt: z.string().nullable(),
  updatedBy: z.object({ id: z.number(), name: z.string() }).nullable(),
  /** Quantas agendas ACTIVE dependem de cada texto. */
  impact: z.object({ activeAgendas: z.number(), activeWithQuestionnaire: z.number(), activeAcceptingMinors: z.number() }),
  limits: z.object({ privacyNoticeMin: z.number(), textMax: z.number() }),
});
export type ConsentConfig = z.infer<typeof ConsentConfigSchema>;

/** Corpo do PUT: substituição completa dos três textos + versão que o admin viu (null se vazio). Nunca envia versão nova. */
export interface ConsentConfigInput {
  privacyNotice: string | null;
  healthConsentText: string | null;
  guardianConsentText: string | null;
  ifVersion: string | null;
  /** Referência da aprovação jurídica (ticket/data), opcional, até LIMITS.approvalRefMax; omitida quando vazia. */
  approvalRef?: string;
}

// ─── Regras de agenda espelhadas do back (validação antecipada no formulário) ─

export type AgePolicy = { minAge: number | null; maxAge: number | null; acceptsMinors: boolean };

/** Texto não vazio. */
export const hasText = (v: string | null | undefined) => (v?.trim().length ?? 0) > 0;

/** Aceita menores de 18: explicitamente ou por minAge < 18. */
export const allowsMinors = (a: AgePolicy) => a.acceptsMinors || (a.minAge != null && a.minAge < LIMITS.adultAge);

/** Há política de idade: o back passa a exigir data de nascimento (REQUIRED). */
export const hasAgePolicy = (a: AgePolicy) => a.minAge != null || a.maxAge != null || a.acceptsMinors;

/** Faixa efetiva aplicada pelo back (sem aceitar menores, o mínimo é 18). */
export function effectiveAgeRange(a: AgePolicy): { min: number; max: number | null } {
  return { min: allowsMinors(a) ? (a.minAge ?? 0) : (a.minAge ?? LIMITS.adultAge), max: a.maxAge };
}

/**
 * Erro do aviso de privacidade GLOBAL no estado final (agenda ACTIVE exige ao menos LIMITS.privacyNoticeMin
 * caracteres). Mesmas mensagens do back.
 */
export function privacyNoticeError(status: string, privacyNotice: string | null | undefined): string | null {
  if (status !== "ACTIVE") return null;
  const length = privacyNotice?.trim().length ?? 0;
  if (length >= LIMITS.privacyNoticeMin) return null;
  return length === 0
    ? "Agenda ativa exige o aviso de privacidade global (Admin > Configurações)"
    : `Aviso de privacidade deve ter ao menos ${LIMITS.privacyNoticeMin} caracteres`;
}

/** Textos de consentimento GLOBAIS exigidos de uma agenda ACTIVE (mesmas chaves/mensagens do back). */
export function consentTextErrors(
  a: {
    status: string;
    publishedQuestionnaireId: number | null;
    healthConsentText: string | null | undefined;
    guardianConsentText: string | null | undefined;
  } & AgePolicy,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (a.status !== "ACTIVE") return errors;
  if (a.publishedQuestionnaireId != null && !hasText(a.healthConsentText)) {
    errors.healthConsentText = "Agenda ativa com questionário exige o consentimento de dados de saúde global (Admin > Configurações)";
  }
  if (allowsMinors(a) && !hasText(a.guardianConsentText)) {
    errors.guardianConsentText = "Agenda que aceita menores exige a autorização do responsável global (Admin > Configurações)";
  }
  return errors;
}

/**
 * Pendências para a agenda ficar ACTIVE segundo o consentimento global (lista vazia = ok). O aviso pesa
 * em toda agenda; saúde só com questionário publicado; responsável só se aceita menores.
 */
export function globalConsentIssues(
  consent: Pick<ConsentConfig, "privacyNotice" | "healthConsentText" | "guardianConsentText">,
  agenda: { publishedQuestionnaireId: number | null } & AgePolicy,
): string[] {
  const notice = privacyNoticeError("ACTIVE", consent.privacyNotice);
  const texts = consentTextErrors({ status: "ACTIVE", ...agenda, healthConsentText: consent.healthConsentText, guardianConsentText: consent.guardianConsentText });
  return [...(notice ? [notice] : []), ...Object.values(texts)];
}

/**
 * Motivos de uma agenda ACTIVE não ser oferecida que o front sabe pela própria agenda. Consentimento global
 * ausente não entra aqui (a agenda não carrega mais esses textos). "Sem horários" só é derivado quando as
 * regras vieram na resposta (o detalhe traz; a listagem não).
 */
export function agendaOfflineReasons(a: Agenda): string[] {
  return a.status === "ACTIVE" && a.regras && a.regras.length === 0 ? ["horários de atendimento"] : [];
}

// ─── Textos de e-mail por agenda (espelho do back; manter em sincronia) ─────

/**
 * Limites dos textos de e-mail personalizados. O corpo do pedido de confirmação (A) é menor: vai a um endereço NÃO
 * verificado, então fica curto.
 */
export const EMAIL_TEMPLATE_LIMITS = { subjectMax: 150, bodyMax: 5000, confirmRequestBodyMax: 1000 } as const;

/**
 * Variáveis aceitas em cada e-mail, separadas por assunto e corpo (minúsculas exatas, entre chaves). Espelho de
 * SGABack. O pedido de confirmação (A) vai a um endereço NÃO verificado: não aceita {nome} nem dados do doador.
 * {link} só existe no corpo (o assunto não leva link).
 */
export const EMAIL_TEMPLATE_VARS = {
  confirmRequest: { subject: ["agenda", "data_hora", "prazo"], body: ["agenda", "data_hora", "prazo", "link"] },
  confirmed: { subject: ["nome", "agenda", "data_hora"], body: ["nome", "agenda", "data_hora", "link"] },
} as const;
export type EmailTemplateKind = keyof typeof EMAIL_TEMPLATE_VARS;

/** URL literal (http://, https://, www., mailto:, tel:): o link do e-mail é sempre o do sistema, via {link}. */
export const EMAIL_LITERAL_URL_RE = /(?:https?:\/\/|www\.|mailto:|tel:)/i;
/** Caracteres bidi e de largura zero (U+200B-200F, U+202A-202E, U+2060, U+2066-2069, U+FEFF): escondem/disfarçam conteúdo. */
export const EMAIL_HIDDEN_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/;

/**
 * Variáveis `{x}` do texto que não estão na lista permitida (únicas, na ordem em que aparecem). Mesma tokenização do
 * back (SGABack/src/shared/captacaoEmailTemplate.ts): só `{identificador}` é variável; `{}`, `{a b}` e pares duplos
 * (`{{x}}`) são texto literal. Paridade garantida por SGABack/src/shared/captacaoEmailTemplate.parity.test.ts.
 */
export function unknownVars(text: string, allowed: readonly string[]): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/\{\{[^{}]*\}\}|\{([A-Za-z_][A-Za-z0-9_]*)\}/g)) {
    const name = m[1];
    if (name !== undefined && !allowed.includes(name) && !found.includes(`{${name}}`)) found.push(`{${name}}`);
  }
  return found;
}

/** Combinação permitida: confirmar por e-mail exige e-mail obrigatório (o que também exclui OFF + EMAIL_CONFIRM). */
export const isValidDeliveryCombination = (p: DeliveryPolicy) => p.confirmationMode !== "EMAIL_CONFIRM" || p.donorEmailMode === "REQUIRED";

/** Sem e-mail obrigatório o CPF identifica o doador e precisa ser obrigatório. */
export const cpfRequiredByEmailMode = (mode: DonorEmailMode) => mode !== "REQUIRED";

/** Erros por campo da política no estado final (mesmas chaves do back: confirmationMode, requiredFields.cpf). */
export function deliveryPolicyErrors(p: DeliveryPolicy, cpfMode: string | undefined): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!isValidDeliveryCombination(p)) errors.confirmationMode = "Confirmação por e-mail exige o e-mail do doador obrigatório";
  if (cpfRequiredByEmailMode(p.donorEmailMode) && cpfMode !== "REQUIRED") {
    errors["requiredFields.cpf"] = "Sem e-mail obrigatório, o CPF do doador precisa ser obrigatório (identificação)";
  }
  return errors;
}

/** CPF com dígitos verificadores válidos (mesma regra do back). */
export function isValidCpf(value: string): boolean {
  const cpf = value.replace(/\D/g, "");
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

// ─── Entradas (payloads) ────────────────────────────────────────────────────

export interface AgendaInput {
  slug: string;
  name: string;
  description: string | null;
  unitId: number;
  serviceId: number;
  status: AgendaStatus;
  timezone: string;
  slotCapacity: number;
  dailyCapacity: number | null;
  minAdvanceMinutes: number;
  maxAdvanceDays: number;
  instructions: string | null;
  requiredFields: RequiredFields;
  minAge: number | null;
  maxAge: number | null;
  acceptsMinors: boolean;
  donorEmailMode: DonorEmailMode;
  confirmationMode: ConfirmationMode;
  /** Vazio => null => texto padrão do sistema. */
  confirmRequestSubject: string | null;
  confirmRequestBody: string | null;
  confirmedSubject: string | null;
  confirmedBody: string | null;
}

/** Corpo de POST /agendamentos/busca: exatamente um dos dois (no corpo, nunca na URL). */
export type PersonSearchInput = { cpf: string } | { email: string };

export type AgendaRegraInput =
  | ({ kind: "WEEKLY"; weekday: number } & RegraTimes)
  | ({ kind: "DATE"; date: string } & RegraTimes);
interface RegraTimes {
  startTime: string;
  endTime: string;
  /** Obrigatório (5..720). */
  slotIntervalMinutes: number;
  slotCapacity: number | null;
  dailyCapacity: number | null;
}

export interface BloqueioInput {
  date: string;
  startTime: string | null;
  endTime: string | null;
  reason: string | null;
}

export interface QuestionarioInput {
  title: string | null;
  perguntas: { key: string; text: string; helpText: string | null; type: QuestionType; required: boolean; opcoes: Opcao[] }[];
  /** `action` só vai no corpo quando for ALERT; omitido = INELIGIBLE (mantém o contrato anterior). */
  regras: { perguntaKey: string; operator: RuleOperator; value: RuleValue; description: string | null; action?: RuleAction }[];
}

// ─── Público (página /#/agendar, sem login) ─────────────────────────────────
// Espelho dos contratos de SGABack/src/services/captacaoBooking.ts (toPublicAgenda, toPublicAppointment, bookingResponse).

/** Tamanho máximo de um token do Turnstile (limite do provedor; espelha o back). */
export const CAPTCHA_TOKEN_MAX = 2048;
/** Token de consulta (`manageToken`): 43 caracteres base64url. */
export const MANAGE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
/** Nome do doador: letras Unicode, espaço, apóstrofo, ponto e hífen (mesma regra do back). */
export const DONOR_NAME_RE = /^[\p{L}\p{M}' .\-’]+$/u;
/** Vagas restantes até as quais o horário é destacado ("poucas vagas") na escolha do doador. */
export const LAST_SLOTS_THRESHOLD = 3;

export const PublicIdNameSchema = z.object({ id: z.number(), name: z.string() });

export const PublicAgendaListItemSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  unit: PublicIdNameSchema.nullable(),
  service: PublicIdNameSchema.nullable(),
  /** Agrupamento da vitrine (tipo de ação da campanha ou atendimento regular); ausente em respostas antigas. */
  category: z.object({ name: z.string(), description: z.string().nullable(), campaign: z.boolean() }).optional(),
  /** Slots disponíveis nos próximos 14 dias; null quando a agenda não tem horários programados. */
  availableSlots: z.object({ available: z.number(), total: z.number() }).nullable().optional(),
});
export type PublicAgendaListItem = z.infer<typeof PublicAgendaListItemSchema>;

export const PublicAgendaListSchema = z.object({
  agendas: z.array(PublicAgendaListItemSchema),
  nextCursor: z.string().nullable(),
});
export type PublicAgendaList = z.infer<typeof PublicAgendaListSchema>;

export const PublicFiltersSchema = z.object({
  services: z.array(PublicIdNameSchema.extend({ agendaCount: z.number().optional() })),
  units: z.array(PublicIdNameSchema),
});
export type PublicFilters = z.infer<typeof PublicFiltersSchema>;

export const PublicQuestionSchema = z.object({
  key: z.string(),
  text: z.string(),
  helpText: z.string().nullable().optional(),
  type: z.enum(QUESTION_TYPES),
  required: z.boolean(),
  opcoes: z.array(OpcaoSchema),
});
export type PublicQuestion = z.infer<typeof PublicQuestionSchema>;

/** Perguntas da campanha (metas personalizadas e situações prioritárias) exibidas ao doador; sem alvo nem prioridade. */
export const PublicCampaignQuestionsSchema = z.object({
  metas: z.array(z.object({
    id: z.number().int(),
    text: z.string(),
    type: z.enum(["LISTA", "SIM_NAO"]),
    required: z.boolean(),
    options: z.array(z.object({ id: z.number().int(), label: z.string() })),
  })),
  situacoes: z.array(z.object({ id: z.number().int(), text: z.string() })),
});
export type PublicCampaignQuestions = z.infer<typeof PublicCampaignQuestionsSchema>;

/** `campaignAnswers` do POST: meta -> id da opção; situação -> true/false (sem escolha = ausente). */
export interface PublicCampaignAnswers {
  metas: Record<string, number>;
  situacoes: Record<string, boolean>;
}

export const PublicAgendaSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  timezone: z.string(),
  instructions: z.string().nullable(),
  privacyNotice: z.string().nullable(),
  consentVersion: z.string().nullable(),
  slotIntervalMinutes: z.number().nullable(),
  minAdvanceMinutes: z.number(),
  maxAdvanceDays: z.number(),
  confirmTtlMinutes: z.number().nullable(),
  /** `name` sempre obrigatório; `email` = modo da agenda (OFF = não pedir); demais conforme requiredFields. */
  fields: z.record(z.string(), z.enum(DONOR_EMAIL_MODES)),
  confirmation: z.enum(CONFIRMATION_MODES),
  requiresCaptcha: z.boolean(),
  /** Cadastro de doador reutilizável ligado (recuperação por código + opção "guardar meus dados"). */
  donorProfileEnabled: z.boolean(),
  minAge: z.number().nullable(),
  maxAge: z.number().nullable(),
  acceptsMinors: z.boolean(),
  guardianConsentText: z.string().nullable(),
  requiresHealthConsent: z.boolean(),
  healthConsentText: z.string().nullable(),
  questionario: z.object({ version: z.number(), title: z.string().nullable(), perguntas: z.array(PublicQuestionSchema) }).nullable(),
  /** Campanha de origem (whitelist: só nome, texto público e período). Default null tolera um back anterior. */
  campaign: z.object({ name: z.string(), publicText: z.string().nullable(), startsOn: z.string(), endsOn: z.string() }).nullable().default(null),
  /** Perguntas da campanha (null/ausente = nenhuma). Default null tolera um back anterior. */
  campaignQuestions: PublicCampaignQuestionsSchema.nullable().default(null),
});
export type PublicAgenda= z.infer<typeof PublicAgendaSchema>;

export const PublicSlotSchema = z.object({ start: z.string(), end: z.string(), time: z.string(), remaining: z.number(), capacity: z.number().int().min(1) });
export type PublicSlot = z.infer<typeof PublicSlotSchema>;
export const PublicAvailabilitySchema = z.object({
  timezone: z.string(),
  from: z.string(),
  to: z.string(),
  days: z.array(z.object({ date: z.string(), slots: z.array(PublicSlotSchema) })),
});
export type PublicAvailability = z.infer<typeof PublicAvailabilitySchema>;

export const PublicAppointmentSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
  slotStart: z.string(),
  slotDate: z.string(),
  confirmExpiresAt: z.string().nullable(),
  confirmable: z.boolean(),
  cancelable: z.boolean(),
  agenda: z.object({ slug: z.string(), name: z.string(), timezone: z.string(), instructions: z.string().nullable() }),
});
export type PublicAppointment = z.infer<typeof PublicAppointmentSchema>;

export const BOOKING_NEXT_STEPS = ["CHECK_EMAIL", "BOOKED"] as const;
export const PublicBookingResponseSchema = z.object({
  appointment: PublicAppointmentSchema,
  emailStatus: z.enum(["PENDING", "SKIPPED", "NONE"]),
  nextStep: z.enum(BOOKING_NEXT_STEPS),
  /** Só nos modos sem confirmação e UMA vez: guardado apenas em memória. */
  manageToken: z.string().optional(),
});
export type PublicBookingResponse = z.infer<typeof PublicBookingResponseSchema>;

export const PublicConfirmResponseSchema = z.object({
  appointment: PublicAppointmentSchema,
  alreadyConfirmed: z.boolean(),
  emailStatus: z.enum(["PENDING", "SKIPPED"]).nullable(),
});
export type PublicConfirmResponse = z.infer<typeof PublicConfirmResponseSchema>;
export const PublicEraseResponseSchema = z.object({ deleted: z.literal(true) });

// ─── Cadastro de doador (recuperação por código enviado ao e-mail) ──────────

export const DONOR_CODE_PURPOSES = ["PREFILL", "ERASE"] as const;
export type DonorCodePurpose = (typeof DONOR_CODE_PURPOSES)[number];
export const DONOR_CODE_LENGTH = 6;
export const DONOR_CODE_RE = /^\d{6}$/;

/** POST /doadores/codigo: sempre 202 {ok:true}, exista ou não o cadastro (anti-enumeração). */
export const DonorCodeRequestSchema = z.object({
  cpf: z.string().regex(/^\d{11}$/),
  email: z.string().trim().max(254),
  purpose: z.enum(DONOR_CODE_PURPOSES),
  captchaToken: z.string().min(1).max(2048).optional(),
}).strict();
export type DonorCodeRequest = z.infer<typeof DonorCodeRequestSchema>;
export const DonorCodeResponseSchema = z.object({ ok: z.literal(true) });

/** POST /doadores/verificar e /doadores/excluir. */
export const DonorCodeVerifySchema = z.object({
  cpf: z.string().regex(/^\d{11}$/),
  email: z.string().trim().max(254),
  code: z.string().regex(DONOR_CODE_RE),
}).strict();
export type DonorCodeVerifyInput = z.infer<typeof DonorCodeVerifySchema>;

export const DonorProfileSchema = z.object({
  name: z.string(),
  phone: z.string().nullable(),
  /** "YYYY-MM-DD". */
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});
export type DonorProfile = z.infer<typeof DonorProfileSchema>;
export const DonorVerifyResponseSchema = z.object({ donor: DonorProfileSchema });

/**
 * GET /e/:empresa/convocacao/:token (link da convocação por WhatsApp, `cv`): agenda + prefill do doador. Só nome, telefone e nascimento
 * (nunca CPF/e-mail); cada campo é opcional (doador fora do espelho => `prefill: {}`). Token inválido/expirado => 404 LINK_INVALIDO.
 */
export const ConvocacaoPrefillSchema = z.object({
  agendaSlug: z.string(),
  prefill: z.object({ name: z.string().optional(), phone: z.string().optional(), birthDate: z.string().optional() }),
});
export type ConvocacaoPrefill = z.infer<typeof ConvocacaoPrefillSchema>;
/** Aptidão por TEMPO (consulta informativa ao cadastro do hemocentro; nunca bloqueia o agendamento). Estrito: fora do contrato = sem aviso. */
export const AptidaoTempoSchema = z.object({
  found: z.boolean(),
  status: z.enum(["APTO", "INAPTO_TEMPO"]).nullable(),
  proximaDoacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  semCpfNoBanco: z.boolean(),
  /** Nome da mãe com letras trocadas por "*" (só para o doador reconhecer; o nome inteiro nunca sai do back). */
  maeMascarada: z.string().max(120).nullable(),
}).strict();
export type AptidaoTempo = z.infer<typeof AptidaoTempoSchema>;
export interface AptidaoTempoInput { nome: string; birthDate: string; cpf?: string }
export const DonorEraseProfileResponseSchema = z.object({ erased: z.literal(true) });

export type PublicAnswerValue = string | number | boolean | string[] | null;

/** Corpo do POST /agendas/:slug/agendamentos (chaves não pedidas pela agenda NÃO são enviadas: o back é strict). */
export interface PublicBookingInput {
  slotStart: string;
  donor: { name: string; email?: string; phone?: string; cpf?: string; birthDate?: string };
  answers: Record<string, PublicAnswerValue>;
  /** Só quando a agenda tem perguntas de campanha e o doador respondeu alguma. */
  campaignAnswers?: PublicCampaignAnswers;
  consent: true;
  consentVersion: string;
  healthConsent?: boolean;
  guardianConsent?: boolean;
  captchaToken?: string;
  /** Consentimento opcional para guardar o cadastro do doador; só é enviado quando marcado. */
  saveProfile?: boolean;
  /** Honeypot: só é enviado se um robô o preencher. */
  /** Honeypot (nome não óbvio); sempre vazio para pessoas. */
  contact_ref?: string;
  /** Token do link da convocação por WhatsApp (`cv`), só quando o agendamento vem desse link: o back marca o link como usado. */
  convocacaoToken?: string;
}

export const PUBLIC_STATUS_LABEL: Record<AppointmentStatus, string> = {
  ...APPOINTMENT_STATUS_LABEL,
  PENDENTE_CONFIRMACAO: "Aguardando sua confirmação",
};
