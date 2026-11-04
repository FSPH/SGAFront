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
 * PENDENTE_CONFIRMACAO: pedido do público que segura a vaga até o doador clicar no link do e-mail
 * (double opt-in) ou o prazo vencer (=> EXPIRADO, dados apagados pela varredura). AGENDADO: confirmado.
 */
export const APPOINTMENT_STATUSES = ["PENDENTE_CONFIRMACAO", "AGENDADO", "CANCELADO", "COMPARECEU", "FALTOU", "EXPIRADO"] as const;
export const ATTENDANCE_STATUSES = ["COMPARECEU", "FALTOU"] as const;
export const EMAIL_STATUSES = ["PENDING", "SENDING", "SENT", "FAILED", "SKIPPED"] as const;
/** Nome e e-mail são sempre obrigatórios (confirmação por e-mail); estes são configuráveis por agenda. */
export const CONFIGURABLE_DONOR_FIELDS = ["phone", "cpf", "birthDate"] as const;
export const FIELD_MODES = ["REQUIRED", "OPTIONAL"] as const;

export type AgendaStatus = (typeof AGENDA_STATUSES)[number];
export type RuleKind = (typeof RULE_KINDS)[number];
export type QuestionnaireStatus = (typeof QUESTIONNAIRE_STATUSES)[number];
export type QuestionType = (typeof QUESTION_TYPES)[number];
export type RuleOperator = (typeof RULE_OPERATORS)[number];
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export type ConfigurableDonorField = (typeof CONFIGURABLE_DONOR_FIELDS)[number];
export type FieldMode = (typeof FIELD_MODES)[number];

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
  questionsMax: 50,
  optionsMax: 30,
  rulesMax: 100,
  agendaRulesMax: 100,
  bloqueiosMax: 500,
  appointmentsPageMax: 100,
  /** Mínimo de caracteres do aviso de privacidade para a agenda ficar ACTIVE. */
  privacyNoticeMin: 200,
  /** Máximo dos textos de consentimento de saúde / autorização do responsável. */
  consentTextMax: 5000,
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

// ─── Respostas (validadas) ──────────────────────────────────────────────────

const dateish = z.string();

export const AgendaRegraSchema = z.object({
  id: z.number().optional(),
  kind: z.enum(RULE_KINDS),
  weekday: z.number().nullable().optional(),
  date: z.string().nullable().optional(),
  startTime: z.string(),
  endTime: z.string(),
  slotIntervalMinutes: z.number().nullable().optional(),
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
  slotIntervalMinutes: z.number(),
  slotCapacity: z.number(),
  dailyCapacity: z.number().nullable(),
  minAdvanceMinutes: z.number(),
  maxAdvanceDays: z.number(),
  instructions: z.string().nullable(),
  requiredFields: RequiredFieldsSchema.nullable().catch({}),
  privacyNotice: z.string().nullable(),
  consentVersion: z.string(),
  // Defaults: tolera um back anterior a estes campos durante o deploy (sem derrubar a tela inteira).
  minAge: z.number().nullable().default(null),
  maxAge: z.number().nullable().default(null),
  acceptsMinors: z.boolean().default(false),
  healthConsentText: z.string().nullable().default(null),
  guardianConsentText: z.string().nullable().default(null),
  /** Opcional: por que o back tira a agenda ACTIVE do ar (códigos). Ausente = o front deriva. */
  offlineReasons: z.array(z.string()).optional(),
  publishedQuestionnaireId: z.number().nullable(),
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

/** Erro do aviso de privacidade no estado final (ACTIVE exige ao menos LIMITS.privacyNoticeMin caracteres). */
export function privacyNoticeError(status: string, privacyNotice: string | null | undefined): string | null {
  if (status !== "ACTIVE") return null;
  const length = privacyNotice?.trim().length ?? 0;
  if (length >= LIMITS.privacyNoticeMin) return null;
  return length === 0
    ? "Agenda ativa exige aviso de privacidade"
    : `Aviso de privacidade deve ter ao menos ${LIMITS.privacyNoticeMin} caracteres`;
}

/** Textos de consentimento exigidos de uma agenda ACTIVE (mesmas chaves/mensagens do back). */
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
    errors.healthConsentText = "Agenda ativa com questionário exige o texto do consentimento de dados de saúde";
  }
  if (allowsMinors(a) && !hasText(a.guardianConsentText)) {
    errors.guardianConsentText = "Agenda que aceita menores exige o texto de autorização do responsável";
  }
  return errors;
}

/** Onde o admin corrige cada pendência: dados gerais (Dialog) ou a aba Horários. */
export type OfflineFix = "general" | "rules";
export interface OfflineIssue {
  code: string;
  label: string;
  fix: OfflineFix;
}

/** Códigos de pendência (os do back, quando ele mandar `offlineReasons`, e os derivados aqui). */
const OFFLINE_ISSUES: Record<string, Omit<OfflineIssue, "code">> = {
  PRIVACY_NOTICE: { label: "aviso de privacidade", fix: "general" },
  HEALTH_CONSENT_TEXT: { label: "texto do consentimento de dados de saúde", fix: "general" },
  GUARDIAN_CONSENT_TEXT: { label: "texto de autorização do responsável", fix: "general" },
  NO_RULES: { label: "horários de atendimento", fix: "rules" },
};

const offlineIssue = (code: string): OfflineIssue =>
  ({ code, ...(OFFLINE_ISSUES[code] ?? { label: `requisito pendente (${code})`, fix: "general" }) });

/**
 * O que falta para uma agenda ACTIVE ser oferecida no site. Usa `offlineReasons` do back quando vier;
 * senão deriva aqui. "Sem horários" só é derivado quando as regras vieram na resposta (o detalhe traz;
 * a listagem não). Lista vazia = no ar (ou agenda não ativa).
 */
export function agendaOfflineIssues(a: Agenda): OfflineIssue[] {
  if (a.status !== "ACTIVE") return [];
  if (a.offlineReasons) return a.offlineReasons.map(offlineIssue);
  const codes: string[] = [];
  if (!hasText(a.privacyNotice)) codes.push("PRIVACY_NOTICE");
  const missing = consentTextErrors(a);
  if (missing.healthConsentText) codes.push("HEALTH_CONSENT_TEXT");
  if (missing.guardianConsentText) codes.push("GUARDIAN_CONSENT_TEXT");
  if (a.regras && a.regras.length === 0) codes.push("NO_RULES");
  return codes.map(offlineIssue);
}

/** Rótulos de {@link agendaOfflineIssues}. */
export const agendaOfflineReasons = (a: Agenda): string[] => agendaOfflineIssues(a).map((i) => i.label);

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
  slotIntervalMinutes: number;
  slotCapacity: number;
  dailyCapacity: number | null;
  minAdvanceMinutes: number;
  maxAdvanceDays: number;
  instructions: string | null;
  requiredFields: RequiredFields;
  privacyNotice: string | null;
  consentVersion: string;
  minAge: number | null;
  maxAge: number | null;
  acceptsMinors: boolean;
  healthConsentText: string | null;
  guardianConsentText: string | null;
}

/** Corpo de POST /agendamentos/busca: exatamente um dos dois (no corpo, nunca na URL). */
export type PersonSearchInput = { cpf: string } | { email: string };

export type AgendaRegraInput =
  | ({ kind: "WEEKLY"; weekday: number } & RegraTimes)
  | ({ kind: "DATE"; date: string } & RegraTimes);
interface RegraTimes {
  startTime: string;
  endTime: string;
  slotIntervalMinutes: number | null;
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
  regras: { perguntaKey: string; operator: RuleOperator; value: RuleValue; description: string | null }[];
}
