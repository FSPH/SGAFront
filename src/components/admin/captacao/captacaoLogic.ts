/** Lógica pura do admin da Captação (sem React): conversões de formulário, validações e sobreposição. */
import { ApiError } from "@/lib/apiClient";
import {
  CHOICE_TYPES, EMAIL_ERROR_LABEL, EMAIL_NOT_RESENDABLE_ERRORS, EMAIL_SKIP_REASON_LABEL, EMAIL_STATUS_LABEL, KEY_RE, LIMITS,
  OPERATORS_BY_TYPE, TIME_RE, isValidCpf, type AppointmentEmail, type PersonSearchInput, type AgendaRegra, type AgendaRegraInput, type AppointmentListItem, type Bloqueio, type BloqueioInput, type Opcao, type Questionario,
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
