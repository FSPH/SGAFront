/** Lógica pura das Campanhas da Captação (sem React): conversões de formulário, validação espelhando o back e avisos. */
import { ApiError } from "@/lib/apiClient";
import { formatDateISO } from "@/lib/format";
import {
  CAMPAIGN_AUDIENCE_LABEL, CAMPAIGN_CODE_RE, CAMPAIGN_LOCATION_TYPE_LABEL, CAMPAIGN_LIMITS as L, campaignBlocksOffer, campaignInvariantErrors, canTransitionCampaign, isHttpsUrl, isValidDateKey, isValidTimeZone,
  type CampaignAgendaPrefill, type CampaignAudienceKind, type CampaignDto, type CampaignGoals, type CampaignIndicators,
  type CampaignInput, type CampaignListItem, type CampaignLocationType, type CampaignStatus, type CampaignUpdate,
} from "@/shared/captacaoCampanha";
import { CONFIGURABLE_DONOR_FIELDS, DONOR_FIELD_LABEL, SLUG_RE, type AgePolicy, type ConfigurableDonorField } from "@/shared/captacao";
import type { PartnerDto, PartnerRef } from "@/shared/captacaoParceiro";
import type { AddressParts } from "@/services/geocodeService";
import type { Service, Unit } from "@/services/adminService";
import {
  DEFAULT_REQUIRED_CHOICES, apiFields, askedFieldsOf, choicesOf, effectiveFieldChoice, errorMessage, isPositiveInt, slugify, toIntOrNull, todayKey,
  type FieldChoice, type FormState as AgendaFormState,
} from "../captacaoLogic";
import { formatZip, isAddressBlank, sameAddress, toAddressValues, type AddressValues } from "../addressLogic";
import { emptyGoalsForm, goalsToForm, goalsToPayload, validateGoals, type GoalsForm } from "./campanhaGoals";

// ─── Formulário ─────────────────────────────────────────────────────────────

/**
 * Parceiro escolhido na campanha. `address` só existe quando o parceiro foi selecionado/cadastrado nesta sessão (vem do
 * cadastro dele) e serve para oferecer "usar o endereço do parceiro"; ao reabrir uma campanha gravada vem só a referência.
 */
export type PartnerSelection = PartnerRef & { address?: AddressValues };

/** Estado do formulário: tudo texto (campos controlados), exceto booleanos e listas. */
export interface CampanhaForm {
  name: string;
  slug: string;
  campaignCode: string;
  /** Id do tipo de ação cadastrado ("" = não escolhido). */
  actionTypeId: string;
  /** Nome do tipo escolhido (só para exibir na revisão; não vai no corpo). */
  actionTypeName: string;
  description: string;
  startsOn: string;
  endsOn: string;
  timezone: string;
  /** `datetime-local` (AAAA-MM-DDTHH:mm) no fuso da campanha. */
  bookingOpensAt: string;
  bookingClosesAt: string;
  unitId: string;
  serviceId: string;
  locationType: CampaignLocationType;
  addressLine: string;
  addressNumber: string;
  addressComplement: string;
  district: string;
  city: string;
  state: string;
  zip: string;
  locationNotes: string;
  goalDonors: string;
  goalFirstTimePct: string;
  /** Metas personalizadas e situações prioritárias (substituem as metas por tipo sanguíneo). */
  customGoals: GoalsForm;
  minAge: string;
  maxAge: string;
  acceptsMinors: boolean;
  minWeightKg: string;
  /** "Dados pedidos ao doador" herdados como valor inicial pelas agendas geradas. */
  requiredFields: Record<ConfigurableDonorField, FieldChoice>;
  audienceKind: CampaignAudienceKind;
  preDonationGuidance: string;
  partner: PartnerSelection | null;
  publicText: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  /** Uma URL https por linha. */
  materialUrls: string;
  internalNotes: string;
  budgetPlanned: string;
  budgetActual: string;
}

const DEFAULT_TIMEZONE = "America/Sao_Paulo";

/** Endereço do formulário no formato do mapa (Nominatim). */
export const addressPartsOf = (f: CampanhaForm): AddressParts => ({
  street: f.addressLine, number: f.addressNumber, district: f.district, city: f.city, state: f.state, zip: f.zip,
});

const str = (v: string | number | null | undefined) => (v == null ? "" : String(v));

// ─── Fuso: datetime-local <-> ISO ───────────────────────────────────────────

/** Deslocamento (ms) do fuso em relação ao UTC no instante dado. */
function tzOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

const LOCAL_DT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** "2026-11-20T08:00" (hora de parede no fuso) -> ISO UTC; null se inválido. */
export function zonedLocalToIso(local: string, timeZone: string): string | null {
  const m = LOCAL_DT_RE.exec(local.trim());
  if (!m || !isValidTimeZone(timeZone) || !isValidDateKey(`${m[1]}-${m[2]}-${m[3]}`)) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (h > 23 || mi > 59) return null;
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = guess - tzOffsetMs(guess, timeZone);
  const result = guess - tzOffsetMs(first, timeZone);
  return new Date(result).toISOString();
}

/** ISO -> "AAAA-MM-DDTHH:mm" na hora de parede do fuso. */
export function isoToZonedLocal(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "";
  const tz = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIMEZONE;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

// ─── Conversões ─────────────────────────────────────────────────────────────

/** Sugestão de código a partir do nome ("Mutirão de Verão" -> "MUTIRAO-DE-VERAO"); "" se não der 3 caracteres. */
export function suggestCode(name: string): string {
  const code = slugify(name).toUpperCase().slice(0, L.code.max).replace(/-+$/g, "");
  return code.length >= L.code.min ? code : "";
}

/** Campanha (detalhe, com `goals`; a listagem não as traz) -> formulário; sem campanha, o formulário vazio. */
export function toForm(c: (CampaignDto & { goals?: CampaignGoals }) | null, defaults: { unitId?: number } = {}): CampanhaForm {
  const tz = c?.timezone ?? DEFAULT_TIMEZONE;
  return {
    name: c?.name ?? "",
    slug: c?.slug ?? "",
    campaignCode: c?.campaignCode ?? "",
    actionTypeId: c ? String(c.actionTypeId) : "",
    actionTypeName: c?.actionTypeName ?? "",
    description: c?.description ?? "",
    startsOn: c?.startsOn ? (c.startsOn.includes("T") ? isoToZonedLocal(c.startsOn, tz) : `${c.startsOn.slice(0, 10)}T00:00`) : "",
    endsOn: c?.endsOn ? (c.endsOn.includes("T") ? isoToZonedLocal(c.endsOn, tz) : `${c.endsOn.slice(0, 10)}T23:59`) : "",
    timezone: tz,
    bookingOpensAt: isoToZonedLocal(c?.bookingOpensAt, tz),
    bookingClosesAt: isoToZonedLocal(c?.bookingClosesAt, tz),
    unitId: c ? String(c.unitId) : defaults.unitId ? String(defaults.unitId) : "",
    serviceId: c ? String(c.serviceId) : "",
    locationType: c?.locationType ?? "UNIDADE_FIXA",
    addressLine: c?.addressLine ?? "",
    addressNumber: c?.addressNumber ?? "",
    addressComplement: c?.addressComplement ?? "",
    district: c?.district ?? "",
    city: c?.city ?? "",
    state: c?.state ?? "",
    zip: formatZip(c?.zip ?? ""),
    locationNotes: c?.locationNotes ?? "",
    goalDonors: str(c?.goalDonors),
    goalFirstTimePct: str(c?.goalFirstTimePct),
    customGoals: c ? goalsToForm(c.goals) : emptyGoalsForm(),
    minAge: str(c?.minAge),
    maxAge: str(c?.maxAge),
    acceptsMinors: c?.acceptsMinors ?? false,
    minWeightKg: str(c?.minWeightKg),
    // null/ausente = padrão da agenda; presente = chave ausente vira "não pedir".
    requiredFields: c?.requiredFields != null ? choicesOf(c.requiredFields) : { ...DEFAULT_REQUIRED_CHOICES },
    audienceKind: c?.audienceKind ?? "ABERTO",
    preDonationGuidance: c?.preDonationGuidance ?? "",
    partner: c?.partner ? { ...c.partner } : null,
    publicText: c?.publicText ?? "",
    utmSource: c?.utmSource ?? "",
    utmMedium: c?.utmMedium ?? "",
    utmCampaign: c?.utmCampaign ?? "",
    materialUrls: (c?.materialUrls ?? []).join("\n"),
    internalNotes: c?.internalNotes ?? "",
    budgetPlanned: str(c?.budgetPlanned),
    budgetActual: str(c?.budgetActual),
  };
}

/** "" -> null; "12" -> 12; qualquer outra coisa -> NaN (a validação acusa). */
export const parseInt0 = (v: string): number | null => {
  const t = v.trim();
  if (t === "") return null;
  return /^\d+$/.test(t) ? Number(t) : Number.NaN;
};

/** Decimal pt-BR ou en ("1.234,50", "1234.5", "-23,55"); "" -> null; inválido -> NaN. */
export const parseDecimal = (v: string): number | null => {
  let t = v.trim();
  if (t === "") return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
};

const orNull = (v: string): string | null => v.trim() || null;
export const splitUrls = (v: string): string[] => v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const nonNan = (n: number | null): number | null => (n === null || Number.isNaN(n) ? null : n);

/** Política de idade do formulário (a campanha a repassa às agendas geradas). */
export const campanhaAgePolicy = (f: Pick<CampanhaForm, "minAge" | "maxAge" | "acceptsMinors">): AgePolicy => ({
  minAge: nonNan(parseInt0(f.minAge)),
  maxAge: nonNan(parseInt0(f.maxAge)),
  acceptsMinors: f.acceptsMinors,
});

/** Escolha EFETIVA do campo: com política de idade a data de nascimento é obrigatória (a campanha sempre pede e-mail). */
export const effectiveRequiredChoice = (f: CampanhaForm, field: ConfigurableDonorField): FieldChoice =>
  effectiveFieldChoice(f.requiredFields, field, campanhaAgePolicy(f), "REQUIRED");

/** Formulário -> corpo da API. Assume validação prévia (valores inválidos viram NaN/null e são barrados antes). */
export function toPayload(f: CampanhaForm): CampaignInput {
  return {
    name: f.name.trim(),
    slug: f.slug.trim(),
    campaignCode: f.campaignCode.trim().toUpperCase(),
    actionTypeId: Number(f.actionTypeId),
    description: orNull(f.description),
    publicText: orNull(f.publicText),
    startsOn: f.startsOn ? (zonedLocalToIso(f.startsOn, f.timezone.trim()) ?? f.startsOn) : f.startsOn,
    endsOn: f.endsOn ? (zonedLocalToIso(f.endsOn, f.timezone.trim()) ?? f.endsOn) : f.endsOn,
    timezone: f.timezone.trim(),
    bookingOpensAt: f.bookingOpensAt ? zonedLocalToIso(f.bookingOpensAt, f.timezone.trim()) : null,
    bookingClosesAt: f.bookingClosesAt ? zonedLocalToIso(f.bookingClosesAt, f.timezone.trim()) : null,
    unitId: Number(f.unitId),
    serviceId: Number(f.serviceId),
    locationType: f.locationType,
    addressLine: orNull(f.addressLine),
    addressNumber: orNull(f.addressNumber),
    addressComplement: orNull(f.addressComplement),
    district: orNull(f.district),
    city: orNull(f.city),
    state: orNull(f.state.toUpperCase()),
    zip: orNull(f.zip.replace(/\D/g, "")),
    locationNotes: orNull(f.locationNotes),
    goalDonors: Number(f.goalDonors),
    goalFirstTimePct: nonNan(parseInt0(f.goalFirstTimePct)),
    // Colunas legadas (o back ainda as exige/aceita): constantes, logo nunca entram no diff; quem manda é `customGoals`.
    goalByBloodType: null,
    minAge: nonNan(parseInt0(f.minAge)),
    maxAge: nonNan(parseInt0(f.maxAge)),
    acceptsMinors: f.acceptsMinors,
    minWeightKg: nonNan(parseInt0(f.minWeightKg)),
    requiredFields: askedFieldsOf((k) => effectiveRequiredChoice(f, k)),
    priorityBloodTypes: [],
    audienceKind: f.audienceKind,
    preDonationGuidance: orNull(f.preDonationGuidance),
    partnerId: f.partner?.id ?? null,
    utmSource: orNull(f.utmSource),
    utmMedium: orNull(f.utmMedium),
    utmCampaign: orNull(f.utmCampaign),
    materialUrls: splitUrls(f.materialUrls),
    internalNotes: orNull(f.internalNotes),
    budgetPlanned: nonNan(parseDecimal(f.budgetPlanned)),
    budgetActual: nonNan(parseDecimal(f.budgetActual)),
    customGoals: goalsToPayload(f.customGoals),
  };
}

/** Só as chaves que mudaram entre dois payloads (PUT parcial: ausente = não muda; null = limpa). */
export function diffPayload(before: CampaignInput, after: CampaignInput): CampaignUpdate {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof CampaignInput)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) out[key] = after[key];
  }
  return out as CampaignUpdate;
}

// ─── Validação (espelha o zod e as invariantes do back) ─────────────────────

export function validateCampanhaForm(f: CampanhaForm): Record<string, string> {
  const e: Record<string, string> = {};
  const text = (key: keyof CampanhaForm, max: number) => {
    if (typeof f[key] === "string" && (f[key] as string).trim().length > max) e[key] = `Até ${max} caracteres`;
  };
  const int = (key: keyof CampanhaForm, min: number, max: number, msg?: string) => {
    const n = parseInt0(f[key] as string);
    if (n !== null && (!Number.isInteger(n) || n < min || n > max)) e[key] = msg ?? `Inteiro entre ${min} e ${max}`;
    return n;
  };

  // Identificação
  const name = f.name.trim();
  if (name.length < L.name.min || name.length > L.name.max) e.name = `Entre ${L.name.min} e ${L.name.max} caracteres`;
  const slug = f.slug.trim();
  if (slug.length < L.slug.min || slug.length > L.slug.max || !SLUG_RE.test(slug)) e.slug = "Use letras minúsculas, números e hífens (2 a 80 caracteres)";
  const code = f.campaignCode.trim().toUpperCase();
  if (!CAMPAIGN_CODE_RE.test(code)) e.campaignCode = "3 a 20 caracteres: letras, números e hífen, começando e terminando por letra ou número";
  if (!isPositiveInt(toIntOrNull(f.actionTypeId))) e.actionTypeId = "Selecione o tipo de ação";
  text("description", L.description);

  // Período e inscrição
  const tzOk = f.timezone.trim() !== "" && f.timezone.trim().length <= 64 && isValidTimeZone(f.timezone.trim());
  if (!tzOk) e.timezone = "Fuso horário inválido (ex.: America/Sao_Paulo)";
  const startsOnIso = f.startsOn && tzOk ? zonedLocalToIso(f.startsOn, f.timezone.trim()) : null;
  if (!f.startsOn) e.startsOn = "Informe a data e horário de início";
  else if (tzOk && !startsOnIso) e.startsOn = "Data e hora inválidas";
  const endsOnIso = f.endsOn && tzOk ? zonedLocalToIso(f.endsOn, f.timezone.trim()) : null;
  if (!f.endsOn) e.endsOn = "Informe a data e horário de fim";
  else if (tzOk && !endsOnIso) e.endsOn = "Data e hora inválidas";
  const opens = f.bookingOpensAt ? (tzOk ? zonedLocalToIso(f.bookingOpensAt, f.timezone.trim()) : null) : null;
  const closes = f.bookingClosesAt ? (tzOk ? zonedLocalToIso(f.bookingClosesAt, f.timezone.trim()) : null) : null;
  if (f.bookingOpensAt && tzOk && !opens) e.bookingOpensAt = "Data e hora inválidas";
  if (f.bookingClosesAt && tzOk && !closes) e.bookingClosesAt = "Data e hora inválidas";

  // Local
  if (!f.unitId) e.unitId = "Selecione a unidade";
  if (!f.serviceId) e.serviceId = "Selecione o serviço";
  text("addressLine", L.addressLine);
  text("addressNumber", L.addressNumber);
  text("addressComplement", L.addressComplement);
  text("district", L.district);
  text("city", L.city);
  text("locationNotes", L.locationNotes);
  if (f.state.trim() && !/^[A-Za-z]{2}$/.test(f.state.trim())) e.state = "Use a sigla da UF (2 letras)";
  if (f.zip.trim() && f.zip.replace(/\D/g, "").length !== 8) e.zip = "CEP deve ter 8 dígitos";

  // Metas
  const donors = parseInt0(f.goalDonors);
  if (donors === null) e.goalDonors = "Informe a meta de participantes";
  else if (!Number.isInteger(donors) || donors < 1 || donors > L.goalMax) e.goalDonors = `Inteiro entre 1 e ${L.goalMax.toLocaleString("pt-BR")}`;
  int("goalFirstTimePct", 0, 100);
  Object.assign(e, validateGoals(f.customGoals));

  // Público
  const minAge = int("minAge", L.age.min, L.age.max);
  const maxAge = int("maxAge", L.age.min, L.age.max);
  int("minWeightKg", 1, L.minWeightKgMax);
  text("preDonationGuidance", L.preDonationGuidance);


  // Divulgação
  text("publicText", L.publicText);
  text("utmSource", L.utm);
  text("utmMedium", L.utm);
  text("utmCampaign", L.utm);
  const urls = splitUrls(f.materialUrls);
  if (urls.length > L.materialUrlsMax) e.materialUrls = `No máximo ${L.materialUrlsMax} links`;
  else {
    const bad = urls.findIndex((u) => u.length > L.url || !isHttpsUrl(u));
    if (bad >= 0) e.materialUrls = `Linha ${bad + 1}: informe uma URL https válida`;
  }

  // Orçamento e notas
  for (const key of ["budgetPlanned", "budgetActual"] as const) {
    const n = parseDecimal(f[key]);
    if (n === null) continue;
    if (Number.isNaN(n) || n < 0 || n > L.budgetMax) e[key] = `Valor entre 0 e ${L.budgetMax.toLocaleString("pt-BR")}`;
    else if (Math.abs(n * 100 - Math.round(n * 100)) >= 1e-6) e[key] = "No máximo 2 casas decimais";
  }
  text("internalNotes", L.internalNotes);

  // Invariantes do estado final (mesma função do back); não sobrescrevem erro de formato já acusado no campo.
  const invariants = campaignInvariantErrors({
    startsOn: e.startsOn ? null : f.startsOn,
    endsOn: e.endsOn ? null : f.endsOn,
    minAge: nonNan(minAge),
    maxAge: nonNan(maxAge),
    acceptsMinors: f.acceptsMinors,
    bookingOpensAt: opens ? new Date(opens) : null,
    bookingClosesAt: closes ? new Date(closes) : null,
    audienceKind: f.audienceKind,
    locationType: f.locationType,
    partnerId: f.partner?.id ?? null,
  });
  for (const [k, v] of Object.entries(invariants)) if (!e[k]) e[k] = v;
  return e;
}

// ─── Etapas do assistente ───────────────────────────────────────────────────

export const CAMPANHA_STEPS = [
  { id: "identificacao", label: "Identificação", description: "Nome, código e tipo" },
  { id: "periodo", label: "Período e inscrição", description: "Quando atende e inscreve" },
  { id: "local", label: "Local", description: "Unidade, serviço e endereço" },
  { id: "metas", label: "Metas", description: "Quanto se espera atender" },
  { id: "publico", label: "Público", description: "Quem pode se inscrever" },
  { id: "divulgacao", label: "Divulgação", description: "Texto público e origem" },
  { id: "orcamento", label: "Orçamento e notas", description: "Orçamento e notas" },
  { id: "revisao", label: "Revisão", description: "Conferir e criar" },
] as const;

export const CAMPANHA_STEP = {
  identificacao: 0, periodo: 1, local: 2, metas: 3, publico: 4, divulgacao: 5, orcamento: 6, revisao: 7,
} as const;

/** Campos de cada etapa (na ordem visual; também serve para focar o primeiro com erro). */
export const CAMPANHA_STEP_FIELDS: Record<number, readonly string[]> = {
  0: ["name", "slug", "campaignCode", "actionTypeId", "description"],
  1: ["timezone", "startsOn", "endsOn", "bookingOpensAt", "bookingClosesAt"],
  2: ["unitId", "serviceId", "locationType", "partnerId", "addressLine", "addressNumber", "addressComplement", "district", "city", "state", "zip", "locationNotes"],
  3: ["goalDonors", "goalFirstTimePct", "customGoals"],
  4: ["minAge", "maxAge", "acceptsMinors", "minWeightKg", "requiredFields", "audienceKind", "preDonationGuidance"],
  5: ["publicText", "utmSource", "utmMedium", "utmCampaign", "materialUrls"],
  6: ["budgetPlanned", "budgetActual", "internalNotes"],
};

/** Campo "raiz" de um caminho de erro ("customGoals.metas.0.nome" -> "customGoals"; "materialUrls.2" -> "materialUrls"). */
const rootField = (path: string) => path.split(".")[0];

/** O que decide em qual etapa o parceiro é escolhido: no Local (local de parceiro) ou em Público (público fechado). */
export type StepContext = Pick<CampanhaForm, "locationType">;

/** Etapa (índice) que edita o campo, ou undefined. O parceiro fica no Local com local de parceiro; senão, em "Público". */
export function stepOfField(path: string, ctx?: StepContext): number | undefined {
  const root = rootField(path);
  if (root === "partnerId") return ctx?.locationType === "PARCEIRO" ? CAMPANHA_STEP.local : CAMPANHA_STEP.publico;
  const entry = Object.entries(CAMPANHA_STEP_FIELDS).find(([, fields]) => fields.includes(root));
  return entry ? Number(entry[0]) : undefined;
}

export const FIELD_ORDER: readonly string[] = Object.values(CAMPANHA_STEP_FIELDS).flat();

/** Id do input (único por campo; "A+" e "A-" não colidem). */
export const fieldId = (path: string) => `campanha-${path.replace(/\./g, "_").replace(/\+/g, "pos").replace(/-/g, "neg")}`;

/** Foca o primeiro campo (ordem visual) com erro. */
export function focusFirstError(errors: Record<string, string>) {
  const keys = Object.keys(errors);
  const first = FIELD_ORDER.find((k) => keys.some((e) => rootField(e) === k));
  if (!first) return;
  const exact = keys.find((e) => rootField(e) === first)!;
  setTimeout(() => document.getElementById(fieldId(exact))?.focus(), 0);
}

/** Mantém só os erros dos campos da etapa. */
export const errorsOfStep = (errors: Record<string, string>, step: number, ctx?: StepContext): Record<string, string> =>
  Object.fromEntries(Object.entries(errors).filter(([k]) => stepOfField(k, ctx) === step));

/** Mantém só os erros dos campos das etapas até `step` (inclusive). */
export const errorsUpToStep = (errors: Record<string, string>, step: number, ctx?: StepContext): Record<string, string> =>
  Object.fromEntries(Object.entries(errors).filter(([k]) => (stepOfField(k, ctx) ?? Infinity) <= step));

/** Etapas (índices) que têm ao menos um erro. */
export function stepsWithErrors(errors: Record<string, string>, ctx?: StepContext): Set<number> {
  const steps = new Set<number>();
  for (const k of Object.keys(errors)) {
    const s = stepOfField(k, ctx);
    if (s !== undefined && Object.keys(errorsOfStep(errors, s, ctx)).length > 0) steps.add(s);
  }
  return steps;
}

/** Menor etapa que tem erro. */
export function firstErrorStep(errors: Record<string, string>, ctx?: StepContext): number | null {
  const steps = Object.keys(errors).map((k) => stepOfField(k, ctx)).filter((s): s is number => s !== undefined);
  return steps.length ? Math.min(...steps) : null;
}

/** Remove dos erros os campos alterados (e os subcampos "campo.xxx"). */
export function clearedFieldErrors(prev: Record<string, string>, changes: Partial<CampanhaForm>): Record<string, string> {
  const changed = new Set(Object.keys(changes));
  // O erro do parceiro (campo `partnerId`) some ao trocar o parceiro ou o que o torna obrigatório.
  if ("partner" in changes || "locationType" in changes || "audienceKind" in changes) changed.add("partnerId");
  return Object.fromEntries(Object.entries(prev).filter(([k]) => !changed.has(rootField(k))));
}

// ─── Parceiro da campanha ───────────────────────────────────────────────────

/** Local de parceiro ou público fechado: a campanha exige um parceiro cadastrado. */
export const needsPartner = (f: Pick<CampanhaForm, "locationType" | "audienceKind">): boolean =>
  f.locationType === "PARCEIRO" || f.audienceKind === "FECHADO_PARCEIRO";

/** Parceiro (cadastro completo) -> seleção do formulário, já com o endereço dele para "usar o endereço do parceiro". */
export const toPartnerSelection = (p: PartnerDto): PartnerSelection => ({ id: p.id, name: p.name, active: p.active, address: toAddressValues(p) });

// ─── Endereço herdado (parceiro / unidade) ─────────────────────────────────

/** Origem de um endereço herdado: o parceiro escolhido ou a unidade fixa. */
export interface InheritedAddress {
  kind: "partner" | "unit";
  name: string;
  address: AddressValues;
}

const EMPTY_ADDRESS: AddressValues = { addressLine: "", addressNumber: "", addressComplement: "", district: "", city: "", state: "", zip: "" };

/** Endereço da unidade (texto livre) como valores do formulário: tudo vai para o logradouro, limitado ao máximo do campo. */
export function unitAddressValues(unit: Pick<Unit, "address"> | undefined): AddressValues | null {
  const text = unit?.address?.trim();
  return text ? { ...EMPTY_ADDRESS, addressLine: text.slice(0, L.addressLine) } : null;
}

const unitOf = (form: Pick<CampanhaForm, "unitId">, units: readonly Unit[]) => units.find((u) => String(u.id) === form.unitId);

/** Endereço que o tipo de local do formulário herda (parceiro no local de parceiro, unidade na unidade fixa); null se não houver. */
export function inheritableAddress(form: CampanhaForm, units: readonly Unit[]): InheritedAddress | null {
  if (form.locationType === "PARCEIRO") {
    const a = form.partner?.address;
    return form.partner && a && !isAddressBlank(a) ? { kind: "partner", name: form.partner.name, address: a } : null;
  }
  if (form.locationType === "UNIDADE_FIXA") {
    const unit = unitOf(form, units);
    const a = unitAddressValues(unit);
    return unit && a ? { kind: "unit", name: unit.name, address: a } : null;
  }
  return null;
}

/**
 * Origem do endereço atual quando ele ainda é exatamente o herdado (do parceiro ou da unidade escolhidos), isto é, não foi
 * editado à mão; senão null. É derivada do estado (sem flag guardada), então vale também ao reabrir a etapa.
 */
export function currentInheritedAddress(form: CampanhaForm, units: readonly Unit[]): InheritedAddress | null {
  if (isAddressBlank(form)) return null;
  const partnerAddr = form.partner?.address;
  if (form.partner && partnerAddr && !isAddressBlank(partnerAddr) && sameAddress(form, partnerAddr)) {
    return { kind: "partner", name: form.partner.name, address: partnerAddr };
  }
  const unit = unitOf(form, units);
  const unitAddr = unitAddressValues(unit);
  return unit && unitAddr && sameAddress(form, unitAddr) ? { kind: "unit", name: unit.name, address: unitAddr } : null;
}

/**
 * Aplica `changes` ao formulário herdando o endereço: se o endereço atual está vazio ou ainda é o herdado (do parceiro/unidade
 * anteriores), passa a ser o do novo parceiro/unidade; se o usuário editou o endereço à mão, nada é sobrescrito. Sem endereço
 * a herdar no novo contexto, o endereço herdado antigo é limpo (o digitado nunca é).
 */
export function withInheritedAddress(form: CampanhaForm, changes: Partial<CampanhaForm>, units: readonly Unit[]): Partial<CampanhaForm> {
  const overwritable = isAddressBlank(form) || currentInheritedAddress(form, units) !== null;
  if (!overwritable) return changes;
  const target = inheritableAddress({ ...form, ...changes }, units);
  if (target) return { ...changes, ...target.address };
  return isAddressBlank(form) ? changes : { ...changes, ...EMPTY_ADDRESS };
}

/** Mudanças do formulário ao escolher um parceiro: herda o endereço dele (se o atual está vazio ou herdado); com endereço editado à mão a tela oferece "usar o endereço do parceiro". */
export function selectPartnerPatch(form: CampanhaForm, p: PartnerDto, units: readonly Unit[] = []): Partial<CampanhaForm> {
  return withInheritedAddress(form, { partner: toPartnerSelection(p) }, units);
}

/** Troca do tipo de local: sem local de parceiro nem público fechado o parceiro é limpo; o endereço herdado acompanha o novo tipo. */
export function locationTypePatch(form: CampanhaForm, locationType: CampaignLocationType, units: readonly Unit[] = []): Partial<CampanhaForm> {
  const changes: Partial<CampanhaForm> = needsPartner({ locationType, audienceKind: form.audienceKind }) ? { locationType } : { locationType, partner: null };
  return withInheritedAddress(form, changes, units);
}

/** Troca da unidade (limpa o serviço que não pertence a ela); com unidade fixa herda o endereço da nova unidade. */
export function unitPatch(form: CampanhaForm, unitId: string, services: readonly Service[], units: readonly Unit[] = []): Partial<CampanhaForm> {
  const keepService = services.some((s) => String(s.id) === form.serviceId && s.unit_id === Number(unitId));
  return withInheritedAddress(form, { unitId, serviceId: keepService ? form.serviceId : "" }, units);
}

/** Limpa o parceiro; o endereço herdado dele sai junto (o digitado fica). */
export const clearPartnerPatch = (form: CampanhaForm, units: readonly Unit[] = []): Partial<CampanhaForm> =>
  withInheritedAddress(form, { partner: null }, units);

/** Troca do público: sem público fechado nem local de parceiro o parceiro é limpo. */
export function audienceKindPatch(form: CampanhaForm, audienceKind: CampaignAudienceKind): Partial<CampanhaForm> {
  return needsPartner({ locationType: form.locationType, audienceKind }) ? { audienceKind } : { audienceKind, partner: null };
}

/** Endereço do parceiro a oferecer na etapa Local (local de parceiro, parceiro escolhido nesta sessão e endereço diferente do atual); senão null. */
export function partnerAddressOffer(form: CampanhaForm): AddressValues | null {
  const a = form.partner?.address;
  if (form.locationType !== "PARCEIRO" || !a || isAddressBlank(a) || sameAddress(form, a)) return null;
  return a;
}

// ─── Erros do servidor ──────────────────────────────────────────────────────

export interface CampanhaServerError {
  /** Erros por campo que o formulário sabe exibir. */
  known: Record<string, string>;
  /** Mensagens de campos que o formulário não conhece. */
  unknown: string[];
  /** Texto para o resumo do formulário. */
  summary: string;
  code?: string;
}

/** Meta/opção/situação com resposta registrada não some: o histórico nunca é apagado. */
export const GOALS_IN_USE_MESSAGE =
  "Há metas, opções ou situações que já têm respostas registradas e não podem ser removidas. Mantenha-as e desligue \"Perguntar no agendamento\" para parar de coletar essa resposta.";

/** Perguntar no agendamento coleta dado de saúde: sem o consentimento de saúde vigente o back recusa (400 em `customGoals.*.perguntar`). */
export const HEALTH_CONSENT_REQUIRED_MESSAGE = "Para perguntar no agendamento é preciso ter o consentimento de saúde publicado em Configurações.";
const isAskPath = (k: string) => /^customGoals\.(metas|situacoes)\.\d+\.perguntar$/.test(k);

export function splitServerError(err: unknown): CampanhaServerError {
  const code = err instanceof ApiError ? err.code : undefined;
  const entries = (err instanceof ApiError && err.fields ? Object.entries(err.fields) : [])
    .map(([k, v]): [string, string] => [k, isAskPath(k) ? HEALTH_CONSENT_REQUIRED_MESSAGE : v]);
  const known = Object.fromEntries(entries.filter(([k]) => stepOfField(k) !== undefined));
  const unknown = entries.filter(([k]) => stepOfField(k) === undefined).map(([, v]) => v);
  const hasKnown = Object.keys(known).length > 0;
  // Conflito de período com agendamentos existentes (a mensagem traz a contagem) e campos travados por agendas vinculadas: a mensagem do back orienta o que fazer.
  const explained = code === "APPOINTMENTS_OUTSIDE_PERIOD" || code === "CAMPAIGN_LOCKED_FIELDS" || code === "CUSTOM_GOALS_NAME_CONFLICT";
  const summary = code === "CUSTOM_GOALS_IN_USE"
    ? GOALS_IN_USE_MESSAGE
    : unknown.length ? unknown.join(" ") : explained || !hasKnown ? errorMessage(err) : "Revise os campos destacados.";
  return { known, unknown, summary, code };
}

/** Mensagem clara para o status/exclusão (códigos do back); o resto usa a mensagem do servidor. */
export function campanhaActionError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "HAS_AGENDAS") {
      return "Esta campanha tem agendas vinculadas e não pode ser excluída. Exclua as agendas (quando não tiverem agendamentos) ou, se a ação não vai mais acontecer, cancele a campanha.";
    }
    if (e.code === "HAS_GOAL_ANSWERS") {
      return "Esta campanha já tem respostas de metas registradas e não pode ser excluída. Se a ação não vai mais acontecer, cancele a campanha.";
    }
    if (e.code === "INVALID_TRANSITION") return "Esta mudança de status não é permitida no estado atual da campanha. Atualize a tela e tente de novo.";
    const field = apiFields(e).status;
    if (field) return field;
  }
  return errorMessage(e);
}

// ─── Avisos de oferta e status ──────────────────────────────────────────────

export type OfferTone = "live" | "warn" | "closed";
export interface OfferNotice {
  tone: OfferTone;
  title: string;
  text: string;
}

/**
 * O que a campanha faz com as agendas vinculadas agora (data local e instante, no fuso da campanha). Fail-closed no back:
 * só `ACTIVE`, dentro de [início, fim] E da janela de inscrição, oferece vagas.
 */
export function offerNotice(
  c: Pick<CampaignDto, "effectiveStatus" | "startsOn" | "endsOn" | "timezone"> & Partial<Pick<CampaignDto, "bookingOpensAt" | "bookingClosesAt">>,
  now: Date = new Date(),
): OfferNotice {
  const tz = isValidTimeZone(c.timezone) ? c.timezone : DEFAULT_TIMEZONE;
  const today = todayKey(now, tz);
  const startsOn = c.startsOn.slice(0, 10);
  const endsOn = c.endsOn.slice(0, 10);
  switch (c.effectiveStatus) {
    case "DRAFT":
      return { tone: "closed", title: "Fora do ar (rascunho)", text: "Enquanto a campanha não for ativada, as agendas vinculadas não aparecem nem oferecem vagas ao público." };
    case "PAUSED":
      return { tone: "closed", title: "Fora do ar (pausada)", text: "As agendas vinculadas deixam de oferecer vagas e saem do site. Os agendamentos já feitos são mantidos." };
    case "ENDED":
      return { tone: "closed", title: "Encerrada", text: "A campanha terminou: as agendas vinculadas estão fora do ar. Os agendamentos já feitos são mantidos." };
    case "CANCELLED":
      return { tone: "closed", title: "Cancelada", text: "As agendas vinculadas estão fora do ar. Os agendamentos já feitos são mantidos." };
    default:
      if (today < startsOn) {
        return {
          tone: "warn",
          title: "Ativa, mas ainda não iniciada",
          text: `O período começa em ${formatDateISO(startsOn)}. Até lá as agendas vinculadas ficam fechadas ao público, mesmo ativas.`,
        };
      }
      if (campaignBlocksOffer({ status: "ACTIVE", startsOn, endsOn, bookingOpensAt: c.bookingOpensAt, bookingClosesAt: c.bookingClosesAt }, today, now)) {
        const opens = c.bookingOpensAt ? new Date(c.bookingOpensAt).getTime() : null;
        if (opens != null && now.getTime() < opens) {
          return {
            tone: "warn",
            title: "Ativa, mas as inscrições ainda não abriram",
            text: `As inscrições abrem em ${dateTimeBr(isoToZonedLocal(c.bookingOpensAt, tz))} (fuso da campanha). Até lá as agendas vinculadas ficam fechadas ao público.`,
          };
        }
        return {
          tone: "closed",
          title: "Inscrições encerradas",
          text: `As inscrições fecharam em ${dateTimeBr(isoToZonedLocal(c.bookingClosesAt, tz))} (fuso da campanha): as agendas vinculadas estão fora do ar. Os agendamentos já feitos são mantidos.`,
        };
      }
      return {
        tone: "live",
        title: "No ar",
        text: `As agendas vinculadas oferecem vagas de ${formatDateISO(startsOn)} a ${formatDateISO(endsOn)}, respeitando as regras de cada agenda e a janela de inscrição. Fora do período, fora da janela ou com a campanha pausada/encerrada, elas saem do ar.`,
      };
  }
}

/** "01/12 a 12/12/2026" (mesmo ano: o ano aparece só no fim); anos diferentes: datas completas. */
export function periodLabel(startsOn: string, endsOn: string): string {
  const start = formatDateISO(startsOn.slice(0, 10));
  const end = formatDateISO(endsOn.slice(0, 10));
  return start.slice(-4) === end.slice(-4) ? `${start.slice(0, 5)} a ${end}` : `${start} a ${end}`;
}

export interface StatusAction {
  to: CampaignStatus;
  label: string;
  confirmTitle: string;
  confirmText: string;
  confirmLabel: string;
  danger: boolean;
}

const ACTION_COPY: Record<CampaignStatus, Omit<StatusAction, "to"> | null> = {
  DRAFT: null,
  ACTIVE: {
    label: "Ativar",
    confirmTitle: "Ativar campanha?",
    confirmText: "As agendas vinculadas que estiverem ativas passam a oferecer vagas ao público dentro do período da campanha. Antes da data de início elas continuam fechadas.",
    confirmLabel: "Sim, ativar",
    danger: false,
  },
  PAUSED: {
    label: "Pausar",
    confirmTitle: "Pausar campanha?",
    confirmText: "As agendas vinculadas saem do ar imediatamente (sem vagas e fora do site). Agendamentos já feitos são mantidos. Dá para retomar depois.",
    confirmLabel: "Sim, pausar",
    danger: false,
  },
  ENDED: {
    label: "Encerrar",
    confirmTitle: "Encerrar campanha?",
    confirmText: "Ação definitiva: a campanha não poderá ser reativada nem gerar novas agendas. As agendas vinculadas saem do ar.",
    confirmLabel: "Sim, encerrar",
    danger: true,
  },
  CANCELLED: {
    label: "Cancelar campanha",
    confirmTitle: "Cancelar campanha?",
    confirmText: "Ação definitiva: a campanha não poderá ser reativada nem gerar novas agendas. As agendas vinculadas saem do ar.",
    confirmLabel: "Sim, cancelar campanha",
    danger: true,
  },
};

/** Ações de status permitidas a partir do status EFETIVO (transições do back). Rascunho -> "Ativar"; pausada -> "Retomar". */
export function statusActions(effective: CampaignStatus): StatusAction[] {
  return (["ACTIVE", "PAUSED", "ENDED", "CANCELLED"] as const)
    .filter((to) => canTransitionCampaign(effective, to))
    .map((to) => {
      const copy = ACTION_COPY[to]!;
      return effective === "PAUSED" && to === "ACTIVE"
        ? { to, ...copy, label: "Retomar", confirmTitle: "Retomar campanha?", confirmLabel: "Sim, retomar" }
        : { to, ...copy };
    });
}

// ─── Revisão (resumo antes de criar) ────────────────────────────────────────

export interface ReviewSection {
  step: number;
  title: string;
  rows: { label: string; value: string }[];
}

const dash = (v: string | null | undefined) => (v && v.trim() ? v.trim() : "—");
const dateTimeBr = (local: string) => (local ? `${formatDateISO(local.slice(0, 10))} ${local.slice(11, 16)}` : "—");

/** "Nome; Telefone (obrigatório); CPF (opcional)": o nome é sempre pedido; o que não é pedido não aparece. */
const donorDataSummary = (f: CampanhaForm): string =>
  ["Nome", ...CONFIGURABLE_DONOR_FIELDS.flatMap((k) => {
    const choice = effectiveRequiredChoice(f, k);
    return choice === "OFF" ? [] : [`${DONOR_FIELD_LABEL[k]} (${choice === "REQUIRED" ? "obrigatório" : "opcional"})`];
  })].join("; ");

/** Resumo legível do formulário, por etapa (a revisão do assistente). */
export function summarizeForm(f: CampanhaForm, units: readonly Unit[], services: readonly Service[]): ReviewSection[] {
  const unit = units.find((u) => String(u.id) === f.unitId)?.name;
  const service = services.find((s) => String(s.id) === f.serviceId)?.name;
  const address = [f.addressLine.trim(), f.addressNumber.trim(), f.addressComplement.trim(), f.district.trim(), [f.city.trim(), f.state.trim()].filter(Boolean).join("/"), f.zip.trim()].filter(Boolean).join(", ");
  const metas = f.customGoals.metas.map((m) => m.nome.trim() || "(sem nome)").join(", ");
  const situacoes = f.customGoals.situacoes.map((s) => s.nome.trim() || "(sem nome)").join(", ");
  const ages = f.minAge || f.maxAge ? `${f.minAge || "—"} a ${f.maxAge || "—"} anos` : "Sem limite";
  return [
    { step: 0, title: "Identificação", rows: [
      { label: "Nome", value: dash(f.name) }, { label: "Identificador", value: dash(f.slug) }, { label: "Código", value: dash(f.campaignCode.toUpperCase()) },
      { label: "Tipo de ação", value: dash(f.actionTypeName) }, { label: "Descrição", value: dash(f.description) },
    ] },
    { step: 1, title: "Período e inscrição", rows: [
      { label: "Período", value: f.startsOn && f.endsOn ? `${dateTimeBr(f.startsOn)} a ${dateTimeBr(f.endsOn)}` : "—" },
      { label: "Fuso horário", value: dash(f.timezone) },
      { label: "Janela de inscrição", value: f.bookingOpensAt || f.bookingClosesAt ? `${dateTimeBr(f.bookingOpensAt)} até ${dateTimeBr(f.bookingClosesAt)}` : "—" },
    ] },
    { step: 2, title: "Local", rows: [
      { label: "Unidade", value: dash(unit) }, { label: "Serviço", value: dash(service) },
      { label: "Tipo de local", value: CAMPAIGN_LOCATION_TYPE_LABEL[f.locationType] }, { label: "Endereço", value: dash(address) },
      { label: "Observações", value: dash(f.locationNotes) },
    ] },
    { step: 3, title: "Metas (indicadores)", rows: [
      { label: "Participantes", value: dash(f.goalDonors) },
      { label: "Primeira vez", value: f.goalFirstTimePct ? `${f.goalFirstTimePct}%` : "—" },
      { label: "Metas personalizadas", value: dash(metas) }, { label: "Situações prioritárias", value: dash(situacoes) },
    ] },
    { step: 4, title: "Público", rows: [
      { label: "Idade", value: ages }, { label: "Aceita menores", value: f.acceptsMinors ? "Sim" : "Não" },
      { label: "Peso mínimo", value: f.minWeightKg ? `${f.minWeightKg} kg` : "—" },
      { label: "Dados pedidos ao doador", value: donorDataSummary(f) },
      { label: "Quem participa", value: CAMPAIGN_AUDIENCE_LABEL[f.audienceKind] }, { label: "Orientações", value: dash(f.preDonationGuidance) },
      { label: "Parceiro", value: f.partner ? `${f.partner.name}${f.partner.active ? "" : " (inativo)"}` : "—" },
    ] },
    { step: 5, title: "Divulgação", rows: [
      { label: "Texto público", value: dash(f.publicText) },
      { label: "UTM", value: [f.utmSource, f.utmMedium, f.utmCampaign].some((v) => v.trim()) ? [f.utmSource, f.utmMedium, f.utmCampaign].map(dash).join(" / ") : "—" },
      { label: "Materiais", value: splitUrls(f.materialUrls).length ? `${splitUrls(f.materialUrls).length} link(s)` : "—" },
    ] },
    { step: 6, title: "Orçamento e notas", rows: [
      { label: "Previsto", value: f.budgetPlanned ? `R$ ${f.budgetPlanned}` : "—" }, { label: "Realizado", value: f.budgetActual ? `R$ ${f.budgetActual}` : "—" },
      { label: "Notas internas", value: dash(f.internalNotes) },
    ] },
  ];
}

/** Avisos da revisão sobre o período escolhido (a campanha sempre nasce em rascunho). */
export function reviewWarnings(f: Pick<CampanhaForm, "startsOn" | "endsOn" | "timezone">, now: Date = new Date()): string[] {
  if (!f.startsOn || !f.endsOn) return [];
  const startsDate = f.startsOn.slice(0, 10);
  const endsDate = f.endsOn.slice(0, 10);
  if (!isValidDateKey(startsDate) || !isValidDateKey(endsDate)) return [];
  const today = todayKey(now, isValidTimeZone(f.timezone) ? f.timezone : DEFAULT_TIMEZONE);
  const out: string[] = [];
  if (endsDate < today) out.push("O período já terminou: não será possível ativar a campanha sem ajustar a data de fim.");
  else if (startsDate > today) out.push(`O período só começa em ${formatDateISO(startsDate)}: mesmo depois de ativada, a campanha e as agendas vinculadas ficam fechadas ao público até lá.`);
  return out;
}

// ─── Indicadores ────────────────────────────────────────────────────────────

/** Largura da barra (0..100): a meta é só indicador e o percentual pode passar de 100. */
export const barWidth = (pct: number | null | undefined): number => (pct == null ? 0 : Math.max(0, Math.min(100, pct)));

export interface CampaignTotals {
  campaigns: number;
  active: number;
  agendas: number;
  scheduled: number;
  attended: number;
  goalDonors: number;
  donorsPct: number | null;
}

/** Soma dos indicadores das campanhas listadas (a página atual). */
export function aggregateIndicators(items: readonly Pick<CampaignListItem, "effectiveStatus" | "goalDonors" | "indicators">[]): CampaignTotals {
  const sum = (pick: (i: CampaignIndicators) => number) => items.reduce((n, c) => n + pick(c.indicators), 0);
  const attended = sum((i) => i.attended);
  const goalDonors = items.reduce((n, c) => n + c.goalDonors, 0);
  return {
    campaigns: items.length,
    active: items.filter((c) => c.effectiveStatus === "ACTIVE").length,
    agendas: sum((i) => i.totalAgendas),
    scheduled: sum((i) => i.scheduled),
    attended,
    goalDonors,
    donorsPct: goalDonors > 0 ? Math.round((attended / goalDonors) * 100) : null,
  };
}

// ─── Rotas e pré-preenchimento da agenda ────────────────────────────────────

/** Rotas (HashRouter) usadas por links simples, sem depender do contexto do roteador. */
export const campanhaHref = (id: number) => `#/captacao/campanhas/${id}`;
export const campanhaPath = (id: number) => `/captacao/campanhas/${id}`;
/** Assistente de nova campanha pré-preenchido com os dados de `id` (Duplicar). */
export const campanhaCloneHref = (id: number) => `/captacao/campanhas/nova?clone=${id}`;

/** Id de rota válido = inteiro positivo; senão null. */
export const parseCampanhaId = (raw: string | undefined): number | null => (raw && /^\d+$/.test(raw) && Number(raw) > 0 ? Number(raw) : null);

/**
 * Sugestão do back (`agendaPrefill`) -> valores iniciais do formulário do AgendaWizard. Unidade e serviço são os da
 * campanha (o back recusa outros); o resto continua editável.
 */
export function prefillToAgendaForm(p: CampaignAgendaPrefill): Partial<AgendaFormState> {
  return {
    // null/ausente: omite a chave (vale o padrão da agenda nova). Presente: escolha completa (ausente = não pedir).
    ...(p.requiredFields != null ? { requiredFields: choicesOf(p.requiredFields) } : {}),
    name: p.name,
    slug: p.slug,
    description: p.description ?? "",
    instructions: p.instructions ?? "",
    unitId: String(p.unitId),
    serviceId: String(p.serviceId),
    timezone: p.timezone,
    minAge: p.minAge != null ? String(p.minAge) : "",
    maxAge: p.maxAge != null ? String(p.maxAge) : "",
    acceptsMinors: p.acceptsMinors,
  };
}
