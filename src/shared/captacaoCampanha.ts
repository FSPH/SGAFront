// Contrato das Campanhas da Captação no front (admin). Espelho MANUAL de SGABack/src/shared/captacaoCampanha.ts:
// domínios fechados, limites, transições, invariantes e respostas (zod). O front não importa código do back; a paridade
// é conferida por captacaoCampanha.parity.test.ts. Manter em sincronia com o back.
import { z } from "zod";
import { AgendaSchema, RequiredFieldsSchema, type RequiredFields } from "./captacao";
import { PartnerRefSchema } from "./captacaoParceiro";

// ─── Domínios fechados ──────────────────────────────────────────────────────

export const CAMPAIGN_STATUSES = ["DRAFT", "ACTIVE", "PAUSED", "ENDED", "CANCELLED"] as const;
export const CAMPAIGN_ACTION_TYPES = [
  "COLETA_EXTERNA_MOVEL",
  "MUTIRAO",
  "CAMPANHA_ONLINE",
  "FIXA_NO_HEMOCENTRO",
  "ESTOQUE_CRITICO",
  "DATA_COMEMORATIVA",
  "OUTRO",
] as const;
export const CAMPAIGN_LOCATION_TYPES = ["UNIDADE_FIXA", "UNIDADE_MOVEL", "PARCEIRO"] as const;
export const CAMPAIGN_AUDIENCE_KINDS = ["ABERTO", "FECHADO_PARCEIRO"] as const;
export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
/** As 27 UFs (26 estados + DF): única forma aceita no campo `state` do endereço (espelha BRAZIL_UFS do back). */
export const BRAZIL_UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA",
  "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] as const;
/** Tipo de resposta de uma meta personalizada (espelha META_RESPONSE_TYPES do back). */
export const META_RESPONSE_TYPES = ["LISTA", "SIM_NAO"] as const;
export type MetaResponseType = (typeof META_RESPONSE_TYPES)[number];

export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type CampaignLocationType = (typeof CAMPAIGN_LOCATION_TYPES)[number];
export type CampaignAudienceKind = (typeof CAMPAIGN_AUDIENCE_KINDS)[number];
export type BloodType = (typeof BLOOD_TYPES)[number];

/** Limites (espelham LIMITS.campaign e LIMITS.age/adultAge do back). */
export const CAMPAIGN_LIMITS = {
  name: { min: 2, max: 150 },
  slug: { min: 2, max: 80 },
  code: { min: 3, max: 20 },
  description: 2000,
  publicText: 5000,
  locationNotes: 1000,
  preDonationGuidance: 3000,
  internalNotes: 5000,
  addressLine: 200,
  addressNumber: 20,
  addressComplement: 100,
  district: 100,
  city: 100,
  url: 500,
  utm: 100,
  materialUrlsMax: 20,
  goalMax: 1_000_000,
  minWeightKgMax: 300,
  budgetMax: 9_999_999_999.99,
  pageMax: 100,
  age: { min: 0, max: 120 },
  adultAge: 18,
} as const;

/** Limites das metas personalizadas e situações prioritárias (espelham GOAL_LIMITS do back). */
export const GOAL_LIMITS = {
  metasMax: 10,
  situacoesMax: 10,
  opcoesMax: 30,
  metaNome: 60,
  opcaoNome: 60,
  situacaoNome: 80,
  perguntaTexto: 200,
  /** Alvo numérico por opção/situação (1..alvoMax). */
  alvoMax: 100_000,
} as const;

/** Opções fixas de uma meta Sim/Não, na ordem em que o back as grava. */
export const SIM_NAO_OPTIONS = ["Sim", "Não"] as const;

/** Código da campanha: maiúsculas, dígitos e hífen, 3..20, começa e termina por alfanumérico. */
export const CAMPAIGN_CODE_RE = /^[A-Z0-9](?:[A-Z0-9-]{1,18})[A-Z0-9]$/;

// ─── Rótulos pt-BR ──────────────────────────────────────────────────────────

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  ENDED: "Encerrada",
  CANCELLED: "Cancelada",
};

export const CAMPAIGN_LOCATION_TYPE_LABEL: Record<CampaignLocationType, string> = {
  UNIDADE_FIXA: "Unidade fixa",
  UNIDADE_MOVEL: "Unidade móvel",
  PARCEIRO: "Local de parceiro",
};

export const CAMPAIGN_AUDIENCE_LABEL: Record<CampaignAudienceKind, string> = {
  ABERTO: "Aberto ao público",
  FECHADO_PARCEIRO: "Fechado (somente público do parceiro)",
};

// ─── Transições de status ───────────────────────────────────────────────────

export const CAMPAIGN_TRANSITIONS: Readonly<Record<CampaignStatus, readonly CampaignStatus[]>> = {
  DRAFT: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["PAUSED", "ENDED", "CANCELLED"],
  PAUSED: ["ACTIVE", "ENDED", "CANCELLED"],
  ENDED: [],
  CANCELLED: [],
};

export const canTransitionCampaign = (from: CampaignStatus, to: CampaignStatus): boolean => CAMPAIGN_TRANSITIONS[from].includes(to);

// O status EFETIVO (ACTIVE/PAUSED com `endsOn` passado = ENDED) vem pronto do back em `effectiveStatus`: o front não o recalcula.

// ─── Janela que a campanha impõe à agenda (espelho de campaignBlocksOffer do back) ──

/** Campos da campanha que decidem a oferta; `bookingOpensAt/ClosesAt` são instantes ISO (com fuso). */
export type CampaignGate = {
  status: string;
  startsOn: string;
  endsOn: string;
  bookingOpensAt?: string | null;
  bookingClosesAt?: string | null;
};

const instantMs = (v: string | null | undefined): number | null => {
  if (v == null) return null;
  const ms = new Date(v).getTime();
  return Number.isNaN(ms) ? null : ms;
};

/**
 * A campanha impede a oferta das agendas vinculadas? `today` = data local (fuso da campanha/agenda); `now` = instante.
 * Fecha: status diferente de ACTIVE, fora de [startsOn, endsOn] ou fora da janela de inscrição (antes de bookingOpensAt
 * ou depois de bookingClosesAt). Mesma regra do back (conferida em captacaoCampanha.parity.test.ts).
 */
export function campaignBlocksOffer(campaign: CampaignGate | null | undefined, today: string, now: Date): boolean {
  if (!campaign) return false;
  if (campaign.status !== "ACTIVE") return true;
  if (today < campaign.startsOn.slice(0, 10) || today > campaign.endsOn.slice(0, 10)) return true;
  const opens = instantMs(campaign.bookingOpensAt);
  const closes = instantMs(campaign.bookingClosesAt);
  const t = now.getTime();
  return (opens != null && t < opens) || (closes != null && t > closes);
}

// ─── Invariantes (estado final) ─────────────────────────────────────────────

export type CampaignInvariantState = {
  startsOn?: string | null;
  endsOn?: string | null;
  minAge?: number | null;
  maxAge?: number | null;
  acceptsMinors?: boolean | null;
  bookingOpensAt?: Date | null;
  bookingClosesAt?: Date | null;
  audienceKind?: string | null;
  locationType?: string | null;
  partnerId?: number | null;
};

/** Erros por campo do estado final (vazio = ok). Mesmas regras e mensagens do back. */
export function campaignInvariantErrors(c: CampaignInvariantState): Record<string, string> {
  const fields: Record<string, string> = {};
  if (c.startsOn && c.endsOn && c.endsOn < c.startsOn) fields.endsOn = "O fim deve ser igual ou posterior ao início";
  if (c.minAge != null && c.maxAge != null && c.minAge > c.maxAge) fields.maxAge = "Idade mínima deve ser menor ou igual à máxima";
  if (c.minAge != null && c.minAge < CAMPAIGN_LIMITS.adultAge && c.acceptsMinors !== true) {
    fields.acceptsMinors = "Idade mínima abaixo de 18 anos exige aceitar menores";
  }
  if (c.bookingOpensAt && c.bookingClosesAt && c.bookingClosesAt.getTime() <= c.bookingOpensAt.getTime()) {
    fields.bookingClosesAt = "O fechamento das inscrições deve ser posterior à abertura";
  }
  // Local de parceiro e público fechado exigem o parceiro cadastrado (o público fechado tem a mensagem prioritária).
  if (c.audienceKind === "FECHADO_PARCEIRO" && !c.partnerId) fields.partnerId = "Público fechado exige um parceiro";
  else if (c.locationType === "PARCEIRO" && !c.partnerId) fields.partnerId = "Local parceiro exige um parceiro";
  return fields;
}

/** URL https sem credenciais (logo e materiais). */
export function isHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** "YYYY-MM-DD" que existe no calendário. */
export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// ─── Entrada (corpo de POST/PUT) ────────────────────────────────────────────

// ─── Metas personalizadas (entrada) ─────────────────────────────────────────

interface OpcaoInput { id?: number | null; nome: string; meta: number | null; prioritaria: boolean }
export interface MetaInput {
  id?: number | null;
  nome: string;
  tipoResposta: MetaResponseType;
  perguntar: boolean;
  perguntaTexto: string | null;
  obrigatoria: boolean;
  opcoes: OpcaoInput[];
}
export interface SituacaoInput { id?: number | null; nome: string; meta: number | null; perguntar: boolean; perguntaTexto: string | null }
/** Lista COMPLETA (replace-all por id): o que não vem é removido; `id` ausente cria; presente atualiza. A ordem do array é a gravada. */
export interface CustomGoalsInput { metas: MetaInput[]; situacoes: SituacaoInput[] }

/** Corpo de POST /campanhas (e, parcial, de PUT). Opcionais vão `null` quando vazios. */
export interface CampaignInput {
  name: string;
  slug: string;
  campaignCode: string;
  /** Tipo de ação cadastrado (GET /tipos-acao). O campo legado `actionType` NÃO é aceito (schema strict do back: 400). */
  actionTypeId: number;
  description: string | null;
  publicText: string | null;
  startsOn: string;
  endsOn: string;
  timezone: string;
  bookingOpensAt: string | null;
  bookingClosesAt: string | null;
  unitId: number;
  serviceId: number;
  locationType: CampaignLocationType;
  addressLine: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  locationNotes: string | null;
  goalDonors: number;
  goalFirstTimePct: number | null;
  /** LEGADO (aceito por compat): as metas por tipo sanguíneo agora são metas personalizadas (`customGoals`). O front envia sempre null. */
  goalByBloodType: Partial<Record<BloodType, number>> | null;
  minAge: number | null;
  maxAge: number | null;
  acceptsMinors: boolean;
  minWeightKg: number | null;
  /** "Dados pedidos ao doador" sugeridos às agendas geradas (OFF = chave ausente); null = padrão da agenda. Só valor inicial. */
  requiredFields: RequiredFields | null;
  /** LEGADO (aceito por compat; obrigatório no schema do back): o front envia sempre []. */
  priorityBloodTypes: BloodType[];
  audienceKind: CampaignAudienceKind;
  preDonationGuidance: string | null;
  /** Parceiro cadastrado; obrigatório com local de parceiro ou público fechado (o back limpa nos demais casos). */
  partnerId: number | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  materialUrls: string[];
  internalNotes: string | null;
  budgetPlanned: number | null;
  budgetActual: number | null;
  /** Metas personalizadas e situações prioritárias (replace-all). Com ela, `metas` e `situacoes` são obrigatórias. */
  customGoals: CustomGoalsInput;
}

export type CampaignUpdate = Partial<CampaignInput>;

// ─── Saída (respostas validadas com zod) ────────────────────────────────────

export const CampaignIndicatorsSchema = z.object({
  totalAgendas: z.number(),
  scheduled: z.number(),
  attended: z.number(),
  noShow: z.number(),
  cancelled: z.number(),
  progress: z.object({
    donors: z.object({ goal: z.number(), value: z.number(), pct: z.number().nullable() }),
    appointments: z.object({ goal: z.number().nullable(), value: z.number(), pct: z.number().nullable() }),
  }),
});
export type CampaignIndicators = z.infer<typeof CampaignIndicatorsSchema>;

const nullableStr = z.string().nullable();
const nullableNum = z.number().nullable();

export const CampaignDtoSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  campaignCode: z.string(),
  /** LEGADO (código derivado do tipo); o front usa actionTypeId/actionTypeName. */
  actionType: z.enum(CAMPAIGN_ACTION_TYPES).optional(),
  actionTypeId: z.number(),
  actionTypeName: z.string(),
  actionTypeDescription: nullableStr,
  status: z.enum(CAMPAIGN_STATUSES),
  effectiveStatus: z.enum(CAMPAIGN_STATUSES),
  description: nullableStr,
  publicText: nullableStr,
  startsOn: z.string(),
  endsOn: z.string(),
  timezone: z.string(),
  bookingOpensAt: nullableStr,
  bookingClosesAt: nullableStr,
  unitId: z.number(),
  /** Nome resolvido pelo back ("Unidade removida" se a unidade não existe mais). */
  unitName: z.string(),
  serviceId: z.number(),
  /** Nome resolvido pelo back ("Serviço removido" se o serviço não existe mais). */
  serviceName: z.string(),
  locationType: z.enum(CAMPAIGN_LOCATION_TYPES),
  addressLine: nullableStr,
  addressNumber: nullableStr,
  addressComplement: nullableStr,
  district: nullableStr,
  city: nullableStr,
  state: nullableStr,
  zip: nullableStr,
  locationNotes: nullableStr,
  goalDonors: z.number(),
  goalBags: nullableNum.optional(), // legado: o front não envia mais; tolerado na resposta
  goalAppointments: nullableNum.optional(), // legado: o front não envia mais; tolerado na resposta
  goalFirstTimePct: nullableNum,
  goalByBloodType: z.record(z.enum(BLOOD_TYPES), z.number()).nullable(),
  minAge: nullableNum,
  maxAge: nullableNum,
  acceptsMinors: z.boolean(),
  minWeightKg: nullableNum,
  requiredFields: RequiredFieldsSchema.nullable().optional(), // opcional: tolera back anterior ao campo durante o deploy
  priorityBloodTypes: z.array(z.enum(BLOOD_TYPES)),
  audienceKind: z.enum(CAMPAIGN_AUDIENCE_KINDS),
  preDonationGuidance: nullableStr,
  responsibleUserId: nullableNum.optional(), // legado: o front não envia mais; tolerado na resposta
  partner: PartnerRefSchema.nullable(),
  utmSource: nullableStr,
  utmMedium: nullableStr,
  utmCampaign: nullableStr,
  materialUrls: z.array(z.string()),
  internalNotes: nullableStr,
  budgetPlanned: nullableNum,
  budgetActual: nullableNum,
  createdBy: nullableNum,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CampaignDto = z.infer<typeof CampaignDtoSchema>;

export const CampaignListItemSchema = CampaignDtoSchema.extend({ indicators: CampaignIndicatorsSchema });
export type CampaignListItem = z.infer<typeof CampaignListItemSchema>;

export const CampaignAgendaRefSchema = z.object({ id: z.number(), slug: z.string(), name: z.string(), status: z.string() });
export type CampaignAgendaRef = z.infer<typeof CampaignAgendaRefSchema>;

export const CampaignAgendaPrefillSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: nullableStr,
  instructions: nullableStr,
  unitId: z.number(),
  serviceId: z.number(),
  timezone: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  minAge: nullableNum,
  maxAge: nullableNum,
  acceptsMinors: z.boolean(),
  requiredFields: RequiredFieldsSchema.nullable().optional(), // sugestão já com a regra de idade; null/ausente = padrão da agenda
});
export type CampaignAgendaPrefill = z.infer<typeof CampaignAgendaPrefillSchema>;

const MetaOpcaoSchema = z.object({ id: z.number(), nome: z.string(), meta: nullableNum, prioritaria: z.boolean(), ordem: z.number() });
const CampaignMetaSchema = z.object({
  id: z.number(),
  nome: z.string(),
  tipoResposta: z.enum(META_RESPONSE_TYPES),
  perguntar: z.boolean(),
  perguntaTexto: nullableStr,
  obrigatoria: z.boolean(),
  ordem: z.number(),
  opcoes: z.array(MetaOpcaoSchema),
});
const CampaignSituacaoSchema = z.object({ id: z.number(), nome: z.string(), meta: nullableNum, perguntar: z.boolean(), perguntaTexto: nullableStr, ordem: z.number() });
/** `goals` do detalhe (gestão): metas personalizadas e situações, com alvo e prioritária. */
export const CampaignGoalsSchema = z.object({ metas: z.array(CampaignMetaSchema), situacoes: z.array(CampaignSituacaoSchema) });
export type CampaignGoals = z.infer<typeof CampaignGoalsSchema>;

const OpcaoProgressSchema = z.object({ id: z.number(), nome: z.string(), realizado: nullableNum, meta: nullableNum, pct: nullableNum, prioritaria: z.boolean(), suppressed: z.boolean() });
const MetaProgressSchema = z.object({
  id: z.number(),
  nome: z.string(),
  opcoes: z.array(OpcaoProgressSchema),
  semMeta: z.object({ opcoes: z.number(), realizado: nullableNum, suppressed: z.boolean() }),
  semResposta: nullableNum,
});
const SituacaoProgressSchema = z.object({ id: z.number(), nome: z.string(), realizado: nullableNum, meta: nullableNum, pct: nullableNum, suppressed: z.boolean() });
/** Realizado (compareceram) por opção e situação: só agregados. */
const GoalsProgressSchema = z.object({ metas: z.array(MetaProgressSchema), situacoes: z.array(SituacaoProgressSchema) });

export const CampaignDetailSchema = CampaignListItemSchema.extend({
  agendas: z.array(CampaignAgendaRefSchema),
  agendaPrefill: CampaignAgendaPrefillSchema,
  goals: CampaignGoalsSchema,
  goalsProgress: GoalsProgressSchema,
});
export type CampaignDetail = z.infer<typeof CampaignDetailSchema>;

export const CampaignListResponseSchema = z.object({
  items: z.array(CampaignListItemSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
});
export type CampaignListResponse = z.infer<typeof CampaignListResponseSchema>;

/** POST /campanhas/:id/agenda (201). */
export const CampaignGeneratedAgendaSchema = z.object({ campaignId: z.number(), agenda: AgendaSchema });
export type CampaignGeneratedAgenda = z.infer<typeof CampaignGeneratedAgendaSchema>;

/** Filtros de GET /campanhas. */
export interface CampaignListFilters {
  status?: CampaignStatus;
  actionTypeId?: number;
  unitId?: number;
  serviceId?: number;
  q?: string;
  page?: number;
  limit?: number;
}
