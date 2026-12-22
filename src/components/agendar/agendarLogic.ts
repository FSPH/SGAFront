import { ApiError } from "@/lib/apiClient";
import { maskPhone } from "@/lib/masks";
import {
  DONOR_NAME_RE, LAST_SLOTS_THRESHOLD, LIMITS, isValidCpf,
  type PublicAgenda, type PublicAgendaListItem, type PublicAnswerValue, type PublicBookingInput, type PublicCampaignAnswers, type PublicQuestion,
} from "@/shared/captacao";

// ─── Datas (sempre "YYYY-MM-DD" do fuso da agenda; sem deslocamento pelo fuso do navegador) ─────────────────

/** "Hoje" no fuso da agenda. */
export function todayInTz(timezone: string, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) return parts;
  } catch { /* fuso desconhecido: cai no UTC */ }
  return now.toISOString().slice(0, 10);
}

export function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Janela `page` (0-based) de consulta de disponibilidade: blocos de até 31 dias contados de hoje, sem passar de
 * `maxAdvanceDays`. null = a página está além do horizonte da agenda.
 */
export function dayWindow(today: string, maxAdvanceDays: number, page: number): { from: string; to: string } | null {
  const span = LIMITS.publicAvailabilityRangeDays;
  const offset = page * span;
  if (offset > maxAdvanceDays) return null;
  return { from: addDays(today, offset), to: addDays(today, Math.min(offset + span - 1, maxAdvanceDays)) };
}

export function hasNextWindow(maxAdvanceDays: number, page: number): boolean {
  return (page + 1) * LIMITS.publicAvailabilityRangeDays <= maxAdvanceDays;
}

const utcFmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...opts });

export function dayParts(dateKey: string): { weekday: string; day: string; month: string; long: string } {
  const d = new Date(`${dateKey}T00:00:00Z`);
  return {
    weekday: utcFmt({ weekday: "short" }).format(d).replace(".", ""),
    day: utcFmt({ day: "2-digit" }).format(d),
    month: utcFmt({ month: "short" }).format(d).replace(".", ""),
    long: utcFmt({ weekday: "long", day: "numeric", month: "long" }).format(d),
  };
}

/** Data/hora legível no fuso da agenda: "quinta-feira, 12 de novembro de 2026 às 09:30". */
export function formatSlotLong(iso: string, timezone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    const date = new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
    const time = new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
    return `${date} às ${time}`;
  } catch {
    return d.toLocaleString("pt-BR");
  }
}

/** Link de consulta: o token fica no fragmento (#), que o navegador não envia ao servidor nem em Referer. */
export function manageLink(token: string): string {
  return `${window.location.origin}${window.location.pathname}#/agendar/agendamento/${token}`;
}

/** Idade em anos completos de `birthDate` no dia `onDate` (ambos "YYYY-MM-DD"); null se a data for inválida. */
export function ageOn(birthDate: string, onDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !/^\d{4}-\d{2}-\d{2}$/.test(onDate)) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [oy, om, od] = onDate.split("-").map(Number);
  let age = oy - by;
  if (om < bm || (om === bm && od < bd)) age -= 1;
  return age;
}

/** Texto de disponibilidade do horário: "2 de 5 vagas" (restantes de total do bloco). */
export function slotAvailabilityLabel(remaining: number, capacity: number): string {
  const total = Math.max(capacity, remaining);
  return `${remaining} de ${total} ${total === 1 ? "vaga" : "vagas"}`;
}

/** Poucas vagas: o horário ganha destaque (cor) na escolha. */
export const isLowAvailability = (remaining: number): boolean => remaining > 0 && remaining <= LAST_SLOTS_THRESHOLD;

export function formatRetry(seconds: number | undefined): string {
  if (!seconds || seconds <= 0) return "alguns instantes";
  if (seconds < 60) return `${Math.ceil(seconds)} segundos`;
  const min = Math.ceil(seconds / 60);
  return min === 1 ? "1 minuto" : `${min} minutos`;
}

// CPF: `isValidCpf` (shared/captacao, mesma regra do back).

// ─── Formulário ─────────────────────────────────────────────────────────────

export interface FormState {
  name: string;
  email: string;
  phone: string;
  cpf: string;
  birthDate: string;
  /** Respostas cruas: BOOLEAN "true"/"false"; MULTI lista; demais texto. */
  answers: Record<string, string | string[]>;
  /** Respostas das perguntas da campanha (meta -> opção; situação -> sim/não). Ausente = sem resposta. */
  campaign: PublicCampaignAnswers;
  consent: boolean;
  healthConsent: boolean;
  guardianConsent: boolean;
  /** Consentimento opcional (sempre começa desmarcado) para guardar o cadastro do doador. */
  saveProfile: boolean;
  /** Honeypot: humanos nunca preenchem. */
  contact_ref: string;
}

export const emptyForm = (): FormState => ({
  name: "", email: "", phone: "", cpf: "", birthDate: "", answers: {}, campaign: { metas: {}, situacoes: {} },
  consent: false, healthConsent: false, guardianConsent: false, saveProfile: false, contact_ref: "",
});

export type FormErrors = Record<string, string>;
export const questionErrorKey = (key: string) => `q:${key}`;
/** Chaves de erro das perguntas da campanha: as MESMAS que o back devolve em `fields` (campaign_meta_<id>, campaign_situacao_<id>). */
export const campaignMetaKey = (id: number) => `campaign_meta_${id}`;
export const campaignSituacaoKey = (id: number) => `campaign_situacao_${id}`;
export const isCampaignErrorKey = (key: string) => key.startsWith("campaign_");

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Modo de um campo configurável; ausente (ou OFF) = a agenda não pede o campo. */
export const fieldMode = (agenda: PublicAgenda, field: "phone" | "cpf" | "birthDate"): "REQUIRED" | "OPTIONAL" | undefined => {
  const mode = agenda.fields[field] as string | undefined;
  return mode === "REQUIRED" || mode === "OPTIONAL" ? mode : undefined;
};
/**
 * Pré-preenchimento do formulário com dados já conhecidos do doador (cadastro recuperado, link da convocação): tudo continua
 * editável; só os campos que a agenda pede. Telefone com DDI 55 vira o formato nacional mascarado; nascimento só "YYYY-MM-DD".
 */
export function donorPrefillPatch(
  agenda: PublicAgenda, donor: { name?: string | null; phone?: string | null; birthDate?: string | null },
): Partial<Pick<FormState, "name" | "phone" | "birthDate">> {
  const patch: Partial<Pick<FormState, "name" | "phone" | "birthDate">> = {};
  if (donor.name?.trim()) patch.name = donor.name.trim();
  if (donor.phone && fieldMode(agenda, "phone")) {
    const d = donor.phone.replace(/\D/g, "");
    if (d) patch.phone = maskPhone(d.length > 11 && d.startsWith("55") ? d.slice(2) : d);
  }
  if (donor.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(donor.birthDate) && fieldMode(agenda, "birthDate")) patch.birthDate = donor.birthDate;
  return patch;
}

/** Política de e-mail; ausente = REQUIRED (default seguro, igual ao back). */
export const emailMode = (agenda: PublicAgenda) => agenda.fields.email ?? "REQUIRED";

/** Recuperação de dados: cadastro ligado na agenda, que pede CPF e e-mail (a chave do cadastro é o par). */
export const donorRecoveryAvailable = (agenda: PublicAgenda): boolean =>
  agenda.donorProfileEnabled && Boolean(fieldMode(agenda, "cpf")) && emailMode(agenda) !== "OFF";

export type ProfileSaveStatus = "ok" | "no-birth-field" | "need-birth" | "minor" | "need-identity";

/**
 * Elegibilidade real do "Guardar meus dados": o back só grava o cadastro de maior de 18 anos, com CPF, e-mail e
 * data de nascimento informados (e depois que o e-mail é confirmado). Só enviamos `saveProfile` quando "ok".
 */
export function profileSaveStatus(agenda: PublicAgenda, form: FormState, slotDate: string): ProfileSaveStatus {
  if (!fieldMode(agenda, "birthDate")) return "no-birth-field";
  if (!fieldMode(agenda, "cpf") || emailMode(agenda) === "OFF" || !form.cpf.trim() || !form.email.trim()) return "need-identity";
  if (!form.birthDate) return "need-birth";
  const age = ageOn(form.birthDate, slotDate);
  if (age === null) return "need-birth";
  return age < LIMITS.adultAge ? "minor" : "ok";
}

/** O responsável precisa autorizar: agenda aceita menores e a idade no dia do horário é < 18. */
export function needsGuardian(agenda: PublicAgenda, birthDate: string, slotDate: string): boolean {
  if (!agenda.acceptsMinors || !birthDate) return false;
  const age = ageOn(birthDate, slotDate);
  return age !== null && age < LIMITS.adultAge;
}

/** Fora da faixa etária pública da agenda (a política é pública; a resposta do back continua genérica). */
export function outsideAgeRange(agenda: PublicAgenda, birthDate: string, slotDate: string): boolean {
  if (!birthDate || (agenda.minAge === null && agenda.maxAge === null)) return false;
  const age = ageOn(birthDate, slotDate);
  if (age === null) return false;
  return (agenda.minAge !== null && age < agenda.minAge) || (agenda.maxAge !== null && age > agenda.maxAge);
}

function validateQuestion(q: PublicQuestion, raw: string | string[] | undefined): string | null {
  const empty = raw === undefined || raw === "" || (Array.isArray(raw) && raw.length === 0);
  if (empty) return q.required ? "Responda esta pergunta" : null;
  if (q.type === "NUMBER" && !Number.isFinite(Number(raw))) return "Informe um número";
  if (q.type === "TEXT" && typeof raw === "string" && raw.length > LIMITS.textAnswerMax) return `Máximo de ${LIMITS.textAnswerMax} caracteres`;
  return null;
}

export function validateForm(agenda: PublicAgenda, form: FormState, slotDate: string, captchaOk: boolean): FormErrors {
  const e: FormErrors = {};
  const name = form.name.trim();
  if (name.length < 2) e.name = "Informe seu nome completo";
  else if (name.length > 120 || !DONOR_NAME_RE.test(name) || !/\p{L}/u.test(name)) e.name = "Use apenas letras, espaços, apóstrofo, ponto ou hífen";

  const em = emailMode(agenda);
  const email = form.email.trim();
  if (em === "REQUIRED" && !email) e.email = "Informe seu e-mail";
  else if (em !== "OFF" && email && (!EMAIL_RE.test(email) || email.length > 254)) e.email = "E-mail inválido";

  const phoneMode = fieldMode(agenda, "phone");
  if (phoneMode) {
    const digits = form.phone.replace(/\D/g, "");
    if (!digits) { if (phoneMode === "REQUIRED") e.phone = "Informe seu telefone"; }
    else if (digits.length < 10 || digits.length > 13) e.phone = "Telefone inválido";
  }
  const cpfMode = fieldMode(agenda, "cpf");
  if (cpfMode) {
    if (!form.cpf.replace(/\D/g, "")) { if (cpfMode === "REQUIRED") e.cpf = "Informe seu CPF"; }
    else if (!isValidCpf(form.cpf)) e.cpf = "CPF inválido";
  }
  const birthMode = fieldMode(agenda, "birthDate");
  if (birthMode) {
    if (!form.birthDate) { if (birthMode === "REQUIRED") e.birthDate = "Informe sua data de nascimento"; }
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate) || form.birthDate > todayInTz(agenda.timezone) || form.birthDate < "1900-01-01") {
      e.birthDate = "Data de nascimento inválida";
    } else if (outsideAgeRange(agenda, form.birthDate, slotDate)) {
      e.birthDate = "Esta agenda não atende a sua faixa etária. Procure a unidade para orientação.";
    }
  }

  for (const q of agenda.questionario?.perguntas ?? []) {
    const msg = validateQuestion(q, form.answers[q.key]);
    if (msg) e[questionErrorKey(q.key)] = msg;
  }

  for (const m of agenda.campaignQuestions?.metas ?? []) {
    // Opção que sumiu numa agenda recarregada conta como sem resposta.
    const chosen = form.campaign.metas[String(m.id)];
    if (m.required && !m.options.some((o) => o.id === chosen)) e[campaignMetaKey(m.id)] = "Resposta obrigatória";
  }

  if (!form.consent) e.consent = "É necessário aceitar o aviso de privacidade";
  if (agenda.requiresHealthConsent && !form.healthConsent) e.healthConsent = "É necessário consentir com o uso dos dados de saúde";
  if (needsGuardian(agenda, form.birthDate, slotDate) && !form.guardianConsent) {
    e.guardianConsent = "Menor de 18 anos: é necessária a autorização do responsável legal";
  }
  if (agenda.requiresCaptcha && !captchaOk) e.captcha = "Confirme que você não é um robô";
  return e;
}

function answerValue(q: PublicQuestion, raw: string | string[] | undefined): PublicAnswerValue | undefined {
  if (raw === undefined || raw === "" || (Array.isArray(raw) && raw.length === 0)) return undefined;
  switch (q.type) {
    case "BOOLEAN": return raw === "true";
    case "NUMBER": return Number(raw);
    case "MULTI_CHOICE": return Array.isArray(raw) ? raw : [raw];
    default: return Array.isArray(raw) ? raw[0] : raw;
  }
}

/** Só respostas a perguntas que a agenda exibe (ids que sobraram de uma agenda recarregada são descartados); undefined se não houver nenhuma. */
function campaignAnswersFor(agenda: PublicAgenda, form: FormState): PublicCampaignAnswers | undefined {
  const questions = agenda.campaignQuestions;
  if (!questions) return undefined;
  const out: PublicCampaignAnswers = { metas: {}, situacoes: {} };
  for (const m of questions.metas) {
    const v = form.campaign.metas[String(m.id)];
    if (v !== undefined && m.options.some((o) => o.id === v)) out.metas[String(m.id)] = v;
  }
  for (const s of questions.situacoes) {
    const v = form.campaign.situacoes[String(s.id)];
    if (v !== undefined) out.situacoes[String(s.id)] = v;
  }
  return Object.keys(out.metas).length || Object.keys(out.situacoes).length ? out : undefined;
}

/** Corpo do POST: só chaves que a agenda pede (o back é strict) e sem campos vazios. */
export function buildBookingInput(
  agenda: PublicAgenda, form: FormState, slotStart: string, slotDate: string, captchaToken: string | null,
): PublicBookingInput {
  const donor: PublicBookingInput["donor"] = { name: form.name.trim() };
  if (emailMode(agenda) !== "OFF" && form.email.trim()) donor.email = form.email.trim();
  if (fieldMode(agenda, "phone") && form.phone.trim()) donor.phone = form.phone.replace(/\D/g, "");
  if (fieldMode(agenda, "cpf") && form.cpf.trim()) donor.cpf = form.cpf.replace(/\D/g, "");
  if (fieldMode(agenda, "birthDate") && form.birthDate) donor.birthDate = form.birthDate;

  const answers: Record<string, PublicAnswerValue> = {};
  for (const q of agenda.questionario?.perguntas ?? []) {
    const v = answerValue(q, form.answers[q.key]);
    if (v !== undefined) answers[q.key] = v;
  }

  const input: PublicBookingInput = {
    slotStart,
    donor,
    answers,
    consent: true,
    consentVersion: agenda.consentVersion ?? "",
  };
  const campaign = campaignAnswersFor(agenda, form);
  if (campaign) input.campaignAnswers = campaign;
  if (agenda.requiresHealthConsent) input.healthConsent = form.healthConsent;
  if (needsGuardian(agenda, form.birthDate, slotDate)) input.guardianConsent = form.guardianConsent;
  if (agenda.requiresCaptcha && captchaToken) input.captchaToken = captchaToken;
  if (agenda.donorProfileEnabled && form.saveProfile && profileSaveStatus(agenda, form, slotDate) === "ok") input.saveProfile = true;
  if (form.contact_ref.trim()) input.contact_ref = form.contact_ref;
  return input;
}

// ─── Erros do POST ──────────────────────────────────────────────────────────

export type BookingErrorKind =
  | "consent" | "rate" | "booked" | "captcha" | "captcha_unavailable" | "slot" | "agenda_changed"
  | "ineligible" | "validation" | "unavailable" | "network" | "other";

export interface BookingErrorInfo {
  kind: BookingErrorKind;
  message: string;
  /** Erros por campo do formulário (chaves de FormErrors). */
  fields: FormErrors;
}

/** "donor.cpf" -> "cpf"; "answers.xyz" -> "q:xyz"; demais iguais. */
export function mapServerField(key: string): string {
  if (key.startsWith("donor.")) return key.slice("donor.".length);
  if (key.startsWith("answers.")) return questionErrorKey(key.slice("answers.".length));
  return key;
}

export function describeBookingError(e: unknown): BookingErrorInfo {
  if (!(e instanceof ApiError)) {
    return { kind: "network", message: "Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.", fields: {} };
  }
  switch (e.code) {
    case "CONSENT_OUTDATED":
      return { kind: "consent", message: "O aviso de privacidade foi atualizado. Leia o novo texto e aceite novamente para continuar.", fields: {} };
    case "ALREADY_BOOKED":
      return { kind: "booked", message: "Já existe um agendamento ativo seu para este dia. Para alterá-lo, use o código recebido ou procure a unidade.", fields: {} };
    case "CAPTCHA_FAILED":
      return { kind: "captcha", message: "Não foi possível validar a verificação de segurança. Tente novamente.", fields: {} };
    case "CAPTCHA_UNAVAILABLE":
      return { kind: "captcha_unavailable", message: "A verificação de segurança está indisponível no momento. Tente novamente em alguns minutos.", fields: {} };
    case "SLOT_FULL":
      return { kind: "slot", message: "Este horário acabou de esgotar. Escolha outro horário.", fields: {} };
    case "AGENDA_CHANGED":
      return { kind: "agenda_changed", message: "A agenda foi atualizada. Revise as informações e confirme novamente.", fields: {} };
    case "INELIGIBLE":
      return { kind: "ineligible", message: e.message || "Não é possível agendar neste momento. Procure a unidade para orientação.", fields: {} };
    default:
      break;
  }
  if (e.status === 429) {
    return { kind: "rate", message: `Muitas tentativas. Aguarde ${formatRetry(e.retryAfterSeconds)} e tente novamente.`, fields: {} };
  }
  if (e.status === 400 && e.code === "INVALID_SLOT") {
    return { kind: "slot", message: "Este horário não está mais disponível. Escolha outro horário.", fields: {} };
  }
  if (e.status === 400 && e.fields) {
    const fields: FormErrors = {};
    for (const [k, v] of Object.entries(e.fields)) fields[mapServerField(k)] = v;
    return { kind: "validation", message: "Confira os campos destacados.", fields };
  }
  if (e.status === 502 || e.status === 503 || e.status === 504) {
    return { kind: "unavailable", message: "O agendamento está indisponível no momento. Tente novamente em alguns minutos.", fields: {} };
  }
  return { kind: "other", message: "Não foi possível concluir o agendamento. Tente novamente.", fields: {} };
}

/**
 * Erros do cadastro de doador. Falha de código é SEMPRE a mesma mensagem (não revela se o cadastro existe,
 * se o código expirou ou se errou).
 */
export function describeDonorCodeError(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    if (e.code === "INVALID_CODE") return "Código inválido ou expirado.";
    if (e.status === 429) return `Muitas tentativas. Aguarde ${formatRetry(e.retryAfterSeconds)} e tente novamente.`;
    if (e.status === 503) return "A recuperação de dados está indisponível no momento. Você ainda pode preencher o formulário manualmente.";
  }
  return describeReadError(e, fallback);
}

/** Mensagem curta e amigável para erros de leitura/consulta (sem vazar detalhe técnico). */
export function describeReadError(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    if (e.status === 404) return "Não encontramos o que você procurou. Verifique o endereço ou o código.";
    if (e.status === 429) return `Muitas consultas. Aguarde ${formatRetry(e.retryAfterSeconds)} e tente novamente.`;
    if (e.status >= 500) return "O serviço está indisponível no momento. Tente novamente em alguns minutos.";
  }
  if (e instanceof Error && e.name === "InvalidTokenError") return "O código informado não é válido.";
  return fallback;
}

export interface AgendaGroup { key: string; name: string; description: string | null; campaign: boolean; items: PublicAgendaListItem[] }

/** Agrupa a vitrine pela categoria (tipo de ação da campanha ou atendimento regular), campanhas antes do atendimento regular. Sem categoria = um grupo só. */
export function groupByCategory(agendas: readonly PublicAgendaListItem[]): AgendaGroup[] {
  const groups = new Map<string, AgendaGroup>();
  for (const a of agendas) {
    const c = a.category ?? { name: "Agendas", description: null, campaign: false };
    const key = `${c.campaign ? "c" : "r"}:${c.name}`;
    const g = groups.get(key) ?? { key, name: c.name, description: c.description, campaign: c.campaign, items: [] };
    g.items.push(a);
    groups.set(key, g);
  }
  return [...groups.values()].sort((x, y) => Number(y.campaign) - Number(x.campaign) || x.name.localeCompare(y.name, "pt-BR"));
}
