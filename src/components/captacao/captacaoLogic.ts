/** Lógica pura do admin da Captação (sem React): conversões de formulário, validações e sobreposição. */
import { ApiError } from "@/lib/apiClient";
import {
  CHOICE_TYPES, CONFIGURABLE_DONOR_FIELDS, EMAIL_ERROR_LABEL, EMAIL_NOT_RESENDABLE_ERRORS, EMAIL_SKIP_REASON_LABEL, EMAIL_STATUS_LABEL, KEY_RE, LIMITS,
  OPERATORS_BY_TYPE, SLUG_RE, TIME_RE, allowsMinors, consentTextErrors, effectiveAgeRange, hasAgePolicy, isValidCpf, privacyNoticeError,
  type AgePolicy, type Agenda, type AgendaInput, type AgendaStatus, type ConfigurableDonorField, type FieldMode, type AppointmentEmail, type PersonSearchInput, type AgendaRegra, type AgendaRegraInput, type AppointmentListItem, type Bloqueio, type BloqueioInput, type Opcao, type Questionario,
  type QuestionarioInput, type QuestionType, type RuleOperator, type RuleValue,
} from "@/shared/captacao";

export const WEEKDAYS_LONG = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"] as const;

export const errorMessage = (e: unknown, fallback = "Não foi possível concluir a operação.") =>
  e instanceof Error && e.message ? e.message : fallback;

/** Erros por campo devolvidos pelo back (400 com `fields`). */
export const apiFields = (e: unknown): Record<string, string> => (e instanceof ApiError && e.fields ? e.fields : {});

/** "Doação de Sangue — Centro" -> "doacao-de-sangue-centro". */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** "" -> null; "12" -> 12; texto inválido -> NaN (a validação acusa). */
export const toIntOrNull = (v: string): number | null => (v.trim() === "" ? null : Number(v));
export const isPositiveInt = (v: number | null) => v !== null && Number.isInteger(v) && v >= 1;

// ─── Regras de atendimento ──────────────────────────────────────────────────

export interface RuleRow {
  kind: "WEEKLY" | "DATE";
  weekday: number;
  date: string;
  startTime: string;
  endTime: string;
  slotIntervalMinutes: string;
  slotCapacity: string;
  dailyCapacity: string;
}

const numToStr = (n: number | null | undefined) => (n == null ? "" : String(n));

export function regraToRow(r: AgendaRegra): RuleRow {
  return {
    kind: r.kind,
    weekday: r.weekday ?? 1,
    date: r.date ?? "",
    startTime: r.startTime,
    endTime: r.endTime,
    slotIntervalMinutes: numToStr(r.slotIntervalMinutes),
    slotCapacity: numToStr(r.slotCapacity),
    dailyCapacity: numToStr(r.dailyCapacity),
  };
}

export const emptyRuleRow = (kind: RuleRow["kind"] = "WEEKLY", weekday = 1): RuleRow => ({
  kind, weekday, date: "", startTime: "08:00", endTime: "12:00", slotIntervalMinutes: "", slotCapacity: "", dailyCapacity: "",
});

const sameDay = (a: RuleRow, b: RuleRow) =>
  a.kind === b.kind && (a.kind === "WEEKLY" ? a.weekday === b.weekday : a.date !== "" && a.date === b.date);

const validRange = (r: { startTime: string; endTime: string }) =>
  TIME_RE.test(r.startTime) && TIME_RE.test(r.endTime) && r.startTime < r.endTime;

/** Índices de janelas que se sobrepõem a outra do mesmo dia (mesma regra do back). */
export function findOverlaps(rows: RuleRow[]): Set<number> {
  const out = new Set<number>();
  rows.forEach((r, i) => {
    for (let j = 0; j < i; j++) {
      const o = rows[j];
      if (validRange(r) && validRange(o) && sameDay(r, o) && r.startTime < o.endTime && o.startTime < r.endTime) {
        out.add(i);
        out.add(j);
      }
    }
  });
  return out;
}

/** Erros por linha (chave = campo), para exibir junto ao input. */
export function validateRuleRow(r: RuleRow): Partial<Record<keyof RuleRow, string>> {
  const e: Partial<Record<keyof RuleRow, string>> = {};
  if (r.kind === "DATE" && !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) e.date = "Informe a data";
  if (!TIME_RE.test(r.startTime)) e.startTime = "Horário inválido";
  if (!TIME_RE.test(r.endTime)) e.endTime = "Horário inválido";
  else if (TIME_RE.test(r.startTime) && r.startTime >= r.endTime) e.endTime = "O fim deve ser depois do início";
  const interval = toIntOrNull(r.slotIntervalMinutes);
  if (interval !== null && (!Number.isInteger(interval) || interval < LIMITS.slotIntervalMinutes.min || interval > LIMITS.slotIntervalMinutes.max)) {
    e.slotIntervalMinutes = `Entre ${LIMITS.slotIntervalMinutes.min} e ${LIMITS.slotIntervalMinutes.max}`;
  }
  const cap = toIntOrNull(r.slotCapacity);
  if (cap !== null && !isPositiveInt(cap)) e.slotCapacity = "Inteiro ≥ 1";
  const daily = toIntOrNull(r.dailyCapacity);
  if (daily !== null && !isPositiveInt(daily)) e.dailyCapacity = "Inteiro ≥ 1";
  return e;
}

export function rowToRegraInput(r: RuleRow): AgendaRegraInput {
  const common = {
    startTime: r.startTime,
    endTime: r.endTime,
    slotIntervalMinutes: toIntOrNull(r.slotIntervalMinutes),
    slotCapacity: toIntOrNull(r.slotCapacity),
    dailyCapacity: toIntOrNull(r.dailyCapacity),
  };
  return r.kind === "WEEKLY" ? { kind: "WEEKLY", weekday: r.weekday, ...common } : { kind: "DATE", date: r.date, ...common };
}

// ─── Bloqueios ──────────────────────────────────────────────────────────────

export interface BlockRow {
  date: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  reason: string;
}

export const bloqueioToRow = (b: Bloqueio): BlockRow => ({
  date: b.date,
  allDay: b.startTime == null,
  startTime: b.startTime ?? "",
  endTime: b.endTime ?? "",
  reason: b.reason ?? "",
});

export function validateBlockRow(b: BlockRow): Partial<Record<keyof BlockRow, string>> {
  const e: Partial<Record<keyof BlockRow, string>> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) e.date = "Informe a data";
  if (!b.allDay) {
    if (!TIME_RE.test(b.startTime)) e.startTime = "Horário inválido";
    if (!TIME_RE.test(b.endTime)) e.endTime = "Horário inválido";
    else if (TIME_RE.test(b.startTime) && b.startTime >= b.endTime) e.endTime = "O fim deve ser depois do início";
  }
  if (b.reason.length > 200) e.reason = "Até 200 caracteres";
  return e;
}

export const rowToBloqueioInput = (b: BlockRow): BloqueioInput => ({
  date: b.date,
  startTime: b.allDay ? null : b.startTime,
  endTime: b.allDay ? null : b.endTime,
  reason: b.reason.trim() || null,
});

// ─── Questionário ───────────────────────────────────────────────────────────

export interface QuestionDraft {
  /** Id local estável para `key` do React e para ligar regras sem depender da chave editável. */
  uid: string;
  key: string;
  text: string;
  helpText: string;
  type: QuestionType;
  required: boolean;
  opcoes: Opcao[];
}

export interface RuleDraft {
  uid: string;
  /** uid da pergunta. */
  questionUid: string;
  operator: RuleOperator;
  /** Valor em texto (lista separada por vírgula para IN em NUMBER/TEXT). */
  value: string;
  /** Valores marcados (IN em perguntas de escolha). */
  values: string[];
  description: string;
}

export interface QuestionnaireDraft {
  title: string;
  questions: QuestionDraft[];
  rules: RuleDraft[];
}

let uidSeq = 0;
export const nextUid = (prefix: string) => `${prefix}${++uidSeq}`;

export const emptyQuestion = (): QuestionDraft => ({
  uid: nextUid("q"), key: "", text: "", helpText: "", type: "BOOLEAN", required: true, opcoes: [],
});

/** Chave sugerida a partir do texto da pergunta ("Pesa mais de 50 kg?" -> "pesa_mais_de_50_kg"). */
export function keyFromText(text: string): string {
  const base = slugify(text).replace(/-/g, "_").slice(0, 40).replace(/_+$/g, "");
  if (!base) return "";
  return /^[a-z]/.test(base) ? base : `p_${base}`.slice(0, 50);
}

function valueToDraft(value: RuleValue, type: QuestionType): { value: string; values: string[] } {
  if (Array.isArray(value)) {
    return CHOICE_TYPES.includes(type) ? { value: "", values: value.map(String) } : { value: value.join(", "), values: [] };
  }
  return { value: String(value), values: [] };
}

export function questionnaireToDraft(q: Questionario | null): QuestionnaireDraft {
  if (!q) return { title: "", questions: [], rules: [] };
  const questions: QuestionDraft[] = q.perguntas.map((p) => ({
    uid: nextUid("q"), key: p.key, text: p.text, helpText: p.helpText ?? "", type: p.type, required: p.required, opcoes: p.opcoes.map((o) => ({ ...o })),
  }));
  const uidByKey = new Map(questions.map((p) => [p.key, p]));
  const rules: RuleDraft[] = q.regras.flatMap((r) => {
    const p = r.perguntaKey ? uidByKey.get(r.perguntaKey) : undefined;
    if (!p) return [];
    return [{ uid: nextUid("r"), questionUid: p.uid, operator: r.operator, description: r.description ?? "", ...valueToDraft(r.value, p.type) }];
  });
  return { title: q.title ?? "", questions, rules };
}

/** Valor da regra no formato do back, ou mensagem de erro. */
export function parseRuleValue(rule: RuleDraft, q: QuestionDraft): { ok: true; value: RuleValue } | { ok: false; error: string } {
  const isChoice = CHOICE_TYPES.includes(q.type);
  if (rule.operator === "IN") {
    if (isChoice) return rule.values.length > 0 ? { ok: true, value: rule.values } : { ok: false, error: "Marque ao menos uma opção" };
    const parts = rule.value.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return { ok: false, error: "Informe ao menos um valor (separados por vírgula)" };
    if (q.type === "NUMBER") {
      const nums = parts.map(Number);
      return nums.some((n) => !Number.isFinite(n)) ? { ok: false, error: "Use apenas números" } : { ok: true, value: nums };
    }
    return { ok: true, value: parts };
  }
  if (q.type === "BOOLEAN") {
    return rule.value === "true" || rule.value === "false" ? { ok: true, value: rule.value === "true" } : { ok: false, error: "Escolha Sim ou Não" };
  }
  if (q.type === "NUMBER") {
    const n = Number(rule.value);
    return rule.value.trim() === "" || !Number.isFinite(n) ? { ok: false, error: "Informe um número" } : { ok: true, value: n };
  }
  if (isChoice) {
    return q.opcoes.some((o) => o.value === rule.value) ? { ok: true, value: rule.value } : { ok: false, error: "Escolha uma opção" };
  }
  return rule.value.trim() ? { ok: true, value: rule.value.trim() } : { ok: false, error: "Informe o valor" };
}

/** Erros com o mesmo formato de caminho do back (`perguntas.0.key`, `regras.1.value`). */
export function validateQuestionnaire(d: QuestionnaireDraft): Record<string, string> {
  const e: Record<string, string> = {};
  if (d.questions.length === 0) e.perguntas = "Adicione ao menos uma pergunta";
  if (d.questions.length > LIMITS.questionsMax) e.perguntas = `Máximo de ${LIMITS.questionsMax} perguntas`;
  const seen = new Set<string>();
  d.questions.forEach((q, i) => {
    if (!KEY_RE.test(q.key)) e[`perguntas.${i}.key`] = "Minúsculas, números e _ (começando por letra)";
    else if (seen.has(q.key)) e[`perguntas.${i}.key`] = "Chave repetida";
    seen.add(q.key);
    if (!q.text.trim()) e[`perguntas.${i}.text`] = "Informe o texto da pergunta";
    if (CHOICE_TYPES.includes(q.type)) {
      if (q.opcoes.length < 2) e[`perguntas.${i}.opcoes`] = "Perguntas de escolha exigem ao menos 2 opções";
      else if (q.opcoes.some((o) => !o.value.trim() || !o.label.trim())) e[`perguntas.${i}.opcoes`] = "Preencha valor e rótulo de todas as opções";
      else if (new Set(q.opcoes.map((o) => o.value.trim())).size !== q.opcoes.length) e[`perguntas.${i}.opcoes`] = "Valores de opção repetidos";
    }
  });
  if (d.rules.length > LIMITS.rulesMax) e.regras = `Máximo de ${LIMITS.rulesMax} regras`;
  d.rules.forEach((r, i) => {
    const q = d.questions.find((x) => x.uid === r.questionUid);
    if (!q) {
      e[`regras.${i}.perguntaKey`] = "Escolha a pergunta";
      return;
    }
    if (!OPERATORS_BY_TYPE[q.type].includes(r.operator)) {
      e[`regras.${i}.operator`] = "Condição não se aplica a este tipo de pergunta";
      return;
    }
    const parsed = parseRuleValue(r, q);
    if (!parsed.ok) e[`regras.${i}.value`] = parsed.error;
  });
  return e;
}

export function draftToInput(d: QuestionnaireDraft): QuestionarioInput {
  return {
    title: d.title.trim() || null,
    perguntas: d.questions.map((q) => ({
      key: q.key,
      text: q.text.trim(),
      helpText: q.helpText.trim() || null,
      type: q.type,
      required: q.required,
      opcoes: CHOICE_TYPES.includes(q.type) ? q.opcoes.map((o) => ({ value: o.value.trim(), label: o.label.trim() })) : [],
    })),
    regras: d.rules.flatMap((r) => {
      const q = d.questions.find((x) => x.uid === r.questionUid);
      if (!q) return [];
      const parsed = parseRuleValue(r, q);
      if (!parsed.ok) return [];
      return [{ perguntaKey: q.key, operator: r.operator, value: parsed.value, description: r.description.trim() || null }];
    }),
  };
}

/** Move o item `index` em `delta` posições (sem sair dos limites). */
export function moveItem<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = list.slice();
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

// ─── Agendamentos ───────────────────────────────────────────────────────────

export interface AppointmentActions {
  /** Presença (PATCH status): só confirmado ou já com presença; pendente/expirado/cancelado dão 409 INVALID_TRANSITION. */
  canAttend: boolean;
  /** Cancelar: confirmado ou pendente ainda no prazo. */
  canCancel: boolean;
  /** Anonimizar visível (ainda não anonimizado). */
  canAnonymize: boolean;
  /** Motivo de o botão Anonimizar ficar desabilitado (o back responderia 409 CANCEL_FIRST). */
  anonymizeBlockedReason: string | null;
}

/**
 * Ações disponíveis para um agendamento no admin, espelhando as transições do back. `status` já vem
 * "efetivo" da API (pendente vencido aparece EXPIRADO), mas o prazo é reconferido com `now`.
 */
export function appointmentActions(
  a: Pick<AppointmentListItem, "status" | "slotStart" | "confirmExpiresAt" | "anonymized">,
  now: Date = new Date(),
): AppointmentActions {
  const t = now.getTime();
  const pendingValid = a.status === "PENDENTE_CONFIRMACAO" && (a.confirmExpiresAt == null || Date.parse(a.confirmExpiresAt) > t);
  const holdsSlot = a.status === "AGENDADO" || pendingValid;
  const future = Date.parse(a.slotStart) > t;
  const live = !a.anonymized;
  return {
    canAttend: live && (a.status === "AGENDADO" || a.status === "COMPARECEU" || a.status === "FALTOU"),
    canCancel: live && holdsSlot,
    canAnonymize: live,
    anonymizeBlockedReason: live && holdsSlot && future
      ? "Cancele o agendamento antes de anonimizar: a vaga ainda está reservada para este doador."
      : null,
  };
}

// ─── E-mails do agendamento ─────────────────────────────────────────────────

type EmailLike = Pick<AppointmentEmail, "status" | "lastError">;

/** Selo do e-mail: SKIPPED diz o motivo (SMTP desativado, teto do destinatário ou da rede). */
export function emailStatusLabel(m: EmailLike): string {
  if (m.status !== "SKIPPED") return EMAIL_STATUS_LABEL[m.status];
  const reason = EMAIL_SKIP_REASON_LABEL[m.lastError ?? "MAILER_DISABLED"];
  return reason ? `${EMAIL_STATUS_LABEL.SKIPPED} (${reason})` : EMAIL_STATUS_LABEL.SKIPPED;
}

/** `lastError` legível: código conhecido traduzido; mensagem crua do SMTP vai como veio (encurtada). */
export function emailErrorText(lastError: string | null | undefined): string | null {
  if (!lastError) return null;
  const known = EMAIL_ERROR_LABEL[lastError];
  if (known) return known;
  const raw = lastError.trim();
  return `Falha no servidor de e-mail: ${raw.length > 160 ? `${raw.slice(0, 160)}…` : raw}`;
}

/** Reenvio só de FAILED cujo corpo ainda existe (o back recusaria os demais). */
export const canResendEmail = (m: EmailLike) =>
  m.status === "FAILED" && !(m.lastError != null && EMAIL_NOT_RESENDABLE_ERRORS.includes(m.lastError));

// ─── Busca por titular ───────────────────────────────────────────────────────

export type PersonSearchMode = "cpf" | "email";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validação local do termo (o back revalida); devolve a mensagem de erro ou null. */
export function personSearchError(mode: PersonSearchMode, term: string): string | null {
  const v = term.trim();
  if (!v) return mode === "cpf" ? "Informe o CPF" : "Informe o e-mail";
  if (mode === "cpf") return isValidCpf(v) ? null : "CPF inválido";
  return v.length <= 254 && EMAIL_RE.test(v) ? null : "E-mail inválido";
}

/** Corpo da busca: só o campo escolhido (o back rejeita os dois juntos), CPF só com dígitos. */
export const toPersonSearchInput = (mode: PersonSearchMode, term: string): PersonSearchInput =>
  mode === "cpf" ? { cpf: term.replace(/\D/g, "") } : { email: term.trim().toLowerCase() };

/** CPF mascarado (mesma regra do back): só os 6 dígitos centrais visíveis. */
export function maskCpf(value: string | null | undefined): string {
  const d = (value ?? "").replace(/\D/g, "");
  if (!d) return "—";
  if (d.length !== 11) return value && value.includes("*") ? value : "***";
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

export function formatCpf(value: string | null | undefined): string {
  const d = (value ?? "").replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : value || "—";
}

/** Resposta do questionário em texto legível. */
export function formatAnswer(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (Array.isArray(value)) return value.length ? value.map(String).join(", ") : "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

// ─── Formulário da agenda (wizard) ──────────────────────────────────────────

export type FieldChoice = FieldMode | "OFF";

export interface FormState {
  name: string;
  slug: string;
  description: string;
  unitId: string;
  serviceId: string;
  status: AgendaStatus;
  timezone: string;
  slotIntervalMinutes: string;
  slotCapacity: string;
  dailyCapacity: string;
  minAdvanceMinutes: string;
  maxAdvanceDays: string;
  instructions: string;
  privacyNotice: string;
  consentVersion: string;
  requiredFields: Record<ConfigurableDonorField, FieldChoice>;
  minAge: string;
  maxAge: string;
  acceptsMinors: boolean;
  healthConsentText: string;
  guardianConsentText: string;
}

/** Textos sob a mesma `consentVersion`: mudar qualquer um faz o back subir a versão sozinho. */
export const CONSENT_TEXTS = [
  ["privacyNotice", "aviso de privacidade"],
  ["healthConsentText", "consentimento de dados de saúde"],
  ["guardianConsentText", "autorização do responsável"],
] as const;

export const agePolicyOf = (f: FormState): AgePolicy => ({
  minAge: toIntOrNull(f.minAge),
  maxAge: toIntOrNull(f.maxAge),
  acceptsMinors: f.acceptsMinors,
});

const isAge = (v: number | null) => v === null || (Number.isInteger(v) && v >= LIMITS.age.min && v <= LIMITS.age.max);

const fieldChoice = (a: Agenda | null, field: ConfigurableDonorField, createDefault: FieldChoice): FieldChoice => {
  if (!a) return createDefault;
  const mode = a.requiredFields?.[field];
  return mode === "REQUIRED" || mode === "OPTIONAL" ? mode : "OFF";
};

export const toForm = (a: Agenda | null, defaultUnitId?: number): FormState => ({
  name: a?.name ?? "",
  slug: a?.slug ?? "",
  description: a?.description ?? "",
  unitId: a ? String(a.unitId) : defaultUnitId ? String(defaultUnitId) : "",
  serviceId: a ? String(a.serviceId) : "",
  status: a?.status ?? "DRAFT",
  timezone: a?.timezone ?? "America/Sao_Paulo",
  slotIntervalMinutes: String(a?.slotIntervalMinutes ?? 15),
  slotCapacity: String(a?.slotCapacity ?? 1),
  dailyCapacity: a?.dailyCapacity != null ? String(a.dailyCapacity) : "",
  minAdvanceMinutes: String(a?.minAdvanceMinutes ?? 60),
  maxAdvanceDays: String(a?.maxAdvanceDays ?? 30),
  instructions: a?.instructions ?? "",
  privacyNotice: a?.privacyNotice ?? "",
  consentVersion: a?.consentVersion ?? "1",
  // Em agenda existente, campo ausente = não pedido; numa nova, sugere só o telefone.
  requiredFields: {
    phone: fieldChoice(a, "phone", "REQUIRED"),
    cpf: fieldChoice(a, "cpf", "OFF"),
    birthDate: fieldChoice(a, "birthDate", "OFF"),
  },
  minAge: a?.minAge != null ? String(a.minAge) : "",
  maxAge: a?.maxAge != null ? String(a.maxAge) : "",
  acceptsMinors: a?.acceptsMinors ?? false,
  healthConsentText: a?.healthConsentText ?? "",
  guardianConsentText: a?.guardianConsentText ?? "",
});

/** Com política de idade o back grava a data de nascimento como REQUIRED; o form mostra e envia o mesmo. */
export const effectiveChoice = (f: FormState, field: ConfigurableDonorField): FieldChoice =>
  field === "birthDate" && hasAgePolicy(agePolicyOf(f)) ? "REQUIRED" : f.requiredFields[field];

/** Validação local (espelha o zod do back nos pontos que o usuário mais erra). Chaves = caminhos do back. */
export function validateAgendaForm(f: FormState, publishedQuestionnaireId: number | null): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = "Informe o nome (mín. 2 caracteres)";
  if (f.slug.length < 2 || !SLUG_RE.test(f.slug)) e.slug = "Use letras minúsculas, números e hífens";
  if (!f.unitId) e.unitId = "Selecione a unidade";
  if (!f.serviceId) e.serviceId = "Selecione o serviço";
  const interval = toIntOrNull(f.slotIntervalMinutes);
  if (interval === null || !Number.isInteger(interval) || interval < LIMITS.slotIntervalMinutes.min || interval > LIMITS.slotIntervalMinutes.max) {
    e.slotIntervalMinutes = `Entre ${LIMITS.slotIntervalMinutes.min} e ${LIMITS.slotIntervalMinutes.max} minutos`;
  }
  if (!isPositiveInt(toIntOrNull(f.slotCapacity))) e.slotCapacity = "Inteiro maior ou igual a 1";
  const daily = toIntOrNull(f.dailyCapacity);
  if (daily !== null && !isPositiveInt(daily)) e.dailyCapacity = "Inteiro maior ou igual a 1 (ou vazio)";
  const minAdv = toIntOrNull(f.minAdvanceMinutes);
  if (minAdv === null || !Number.isInteger(minAdv) || minAdv < 0 || minAdv > LIMITS.minAdvanceMinutesMax) e.minAdvanceMinutes = "Entre 0 e 86400 minutos";
  const maxAdv = toIntOrNull(f.maxAdvanceDays);
  if (maxAdv === null || !Number.isInteger(maxAdv) || maxAdv < LIMITS.maxAdvanceDays.min || maxAdv > LIMITS.maxAdvanceDays.max) {
    e.maxAdvanceDays = `Entre ${LIMITS.maxAdvanceDays.min} e ${LIMITS.maxAdvanceDays.max} dias`;
  }
  if (!f.timezone.trim()) e.timezone = "Informe o fuso horário";
  if (!f.consentVersion.trim()) e.consentVersion = "Informe a versão do consentimento";
  const policy = agePolicyOf(f);
  const ageMsg = `Entre ${LIMITS.age.min} e ${LIMITS.age.max} anos (ou vazio)`;
  if (!isAge(policy.minAge)) e.minAge = ageMsg;
  if (!isAge(policy.maxAge)) e.maxAge = ageMsg;
  else if (isAge(policy.minAge) && policy.minAge !== null && policy.maxAge !== null && policy.minAge > policy.maxAge) {
    e.maxAge = "Idade mínima deve ser menor ou igual à máxima";
  }
  // Estado final exigido pelo back para ACTIVE (mesmas chaves/mensagens).
  const notice = privacyNoticeError(f.status, f.privacyNotice);
  if (notice) e.privacyNotice = notice;
  Object.assign(e, consentTextErrors({
    status: f.status,
    publishedQuestionnaireId,
    healthConsentText: f.healthConsentText,
    guardianConsentText: f.guardianConsentText,
    ...policy,
  }));
  return e;
}

export const toPayload = (f: FormState): AgendaInput => ({
  name: f.name.trim(),
  slug: f.slug,
  description: f.description.trim() || null,
  unitId: Number(f.unitId),
  serviceId: Number(f.serviceId),
  status: f.status,
  timezone: f.timezone.trim(),
  slotIntervalMinutes: Number(f.slotIntervalMinutes),
  slotCapacity: Number(f.slotCapacity),
  dailyCapacity: toIntOrNull(f.dailyCapacity),
  minAdvanceMinutes: Number(f.minAdvanceMinutes),
  maxAdvanceDays: Number(f.maxAdvanceDays),
  instructions: f.instructions.trim() || null,
  privacyNotice: f.privacyNotice.trim() || null,
  consentVersion: f.consentVersion.trim(),
  requiredFields: Object.fromEntries(
    CONFIGURABLE_DONOR_FIELDS.map((k) => [k, effectiveChoice(f, k)] as const).filter(([, v]) => v !== "OFF"),
  ) as AgendaInput["requiredFields"],
  minAge: toIntOrNull(f.minAge),
  maxAge: toIntOrNull(f.maxAge),
  acceptsMinors: f.acceptsMinors,
  healthConsentText: f.healthConsentText.trim() || null,
  guardianConsentText: f.guardianConsentText.trim() || null,
});

/** Resumo legível da faixa etária que o back aplicará. */
export function ageSummary(p: AgePolicy): string {
  if (!hasAgePolicy(p)) return "Sem checagem de idade.";
  const { min, max } = effectiveAgeRange(p);
  const range = max == null ? `${min} anos ou mais` : `de ${min} a ${max} anos`;
  const notes: string[] = [];
  if (!allowsMinors(p) && p.minAge == null) notes.push(`Sem aceitar menores, o mínimo é ${LIMITS.adultAge}.`);
  if (!p.acceptsMinors && p.minAge != null && p.minAge < LIMITS.adultAge) {
    notes.push(`Idade mínima abaixo de ${LIMITS.adultAge} já faz a agenda aceitar menores (com autorização do responsável).`);
  }
  return [`Faixa aplicada: ${range}, contada no dia do horário.`, ...notes].join(" ");
}

/** Campos do formulário, na ordem visual (para focar o primeiro com erro). */
export const FIELD_ORDER = [
  "name", "slug", "unitId", "serviceId", "status", "description", "slotIntervalMinutes", "slotCapacity", "dailyCapacity",
  "minAdvanceMinutes", "maxAdvanceDays", "timezone", "minAge", "maxAge", "acceptsMinors",
  "requiredFields.phone", "requiredFields.cpf", "requiredFields.birthDate",
  "instructions", "privacyNotice", "healthConsentText", "guardianConsentText", "consentVersion",
];
export const fieldId = (path: string) => `agenda-${path.replace(/\./g, "-")}`;

/** Campos de {@link FormState} que cada etapa (índice) do wizard edita; as etapas só de editor (2, 3, 6) não têm campos. */
export const WIZARD_STEP_FIELDS: Record<number, readonly string[]> = {
  0: ["name", "slug", "unitId", "serviceId", "timezone", "description"],
  1: ["slotIntervalMinutes", "slotCapacity", "dailyCapacity", "minAdvanceMinutes", "maxAdvanceDays"],
  4: ["minAge", "maxAge", "acceptsMinors", "requiredFields.phone", "requiredFields.cpf", "requiredFields.birthDate"],
  5: ["instructions", "privacyNotice", "healthConsentText", "guardianConsentText", "consentVersion"],
  7: ["status"],
};

/** Etapa (índice) que edita o campo, ou undefined se o campo não pertence a nenhuma. */
export function stepOfField(path: string): number | undefined {
  const entry = Object.entries(WIZARD_STEP_FIELDS).find(([, fields]) => fields.includes(path));
  return entry ? Number(entry[0]) : undefined;
}

// ─── Agendados do dia ───────────────────────────────────────────────────────

/** Fuso do "hoje" do módulo (mesmo padrão do back para `date` omitido). */
export const DAY_TZ = "America/Sao_Paulo";

/** Data de hoje (YYYY-MM-DD) no fuso informado. */
export const todayKey = (now: Date = new Date(), timeZone: string = DAY_TZ): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Hora (HH:mm) de um instante ISO no fuso informado. */
export const formatTime = (iso: string, timeZone: string = DAY_TZ): string =>
  new Intl.DateTimeFormat("pt-BR", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Mantém só os erros dos campos da etapa. */
export const pickStepErrors = (errors: Record<string, string>, step: number): Record<string, string> =>
  Object.fromEntries(Object.entries(errors).filter(([k]) => WIZARD_STEP_FIELDS[step]?.includes(k)));

/** Mensagens claras para os erros do check-in/lista do dia (códigos do back); o resto usa a mensagem do servidor. */
const ATTENDANCE_ERROR_TEXT: Record<string, string> = {
  ATTENDANCE_DAY_ONLY: "O atendimento só enxerga os agendamentos de hoje. Volte para a data de hoje.",
  OUTSIDE_ATTENDANCE_DAY: "O check-in só pode ser feito no dia do agendamento.",
  INVALID_TRANSITION: "Este agendamento não aceita essa ação agora (ainda não foi confirmado pelo doador ou já teve a presença registrada).",
};

export function attendanceErrorMessage(e: unknown, fallback?: string): string {
  const code = e instanceof ApiError ? e.code : undefined;
  return (code && ATTENDANCE_ERROR_TEXT[code]) || errorMessage(e, fallback);
}

/** Id de rota válido = inteiro positivo; senão null. */
export const parseAgendaId = (raw: string | undefined): number | null =>
  raw !== undefined && /^\d{1,9}$/.test(raw) && Number(raw) >= 1 ? Number(raw) : null;
