/** Lógica pura do admin da Captação (sem React): conversões de formulário, validações e sobreposição. */
import { ApiError } from "@/lib/apiClient";
import {
  EMAIL_HIDDEN_CHARS_RE, EMAIL_LITERAL_URL_RE, EMAIL_TEMPLATE_LIMITS, EMAIL_TEMPLATE_VARS, unknownVars, type EmailTemplateKind,
  CHOICE_TYPES, CONFIGURABLE_DONOR_FIELDS, EMAIL_ERROR_LABEL, EMAIL_NOT_RESENDABLE_ERRORS, EMAIL_SKIP_REASON_LABEL, EMAIL_STATUS_LABEL, KEY_RE, LIMITS,
  OPERATORS_BY_TYPE, CONSENT_FIELDS, cpfRequiredByEmailMode, deliveryPolicyErrors, SLUG_RE, TIME_RE, allowsMinors, effectiveAgeRange, hasAgePolicy, isValidCpf,
  type AgePolicy, type Agenda, type AgendaInput, type AgendaStatus, type ConfigurableDonorField, type FieldMode, type RequiredFields, type DeliveryPolicy, type DonorEmailMode, type ConfirmationMode, type AppointmentEmail, type PersonSearchInput, type AgendaRegra, type AgendaRegraInput, type AppointmentListItem, type Bloqueio, type BloqueioInput, type Opcao, type Questionario,
  type QuestionarioInput, type QuestionType, type RuleOperator, type RuleValue, DEFAULT_RULE_ACTION, type RuleAction,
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

/**
 * Uma janela do editor. WEEKLY vale para um CONJUNTO de dias da semana (`weekdays`); o back guarda 1 regra por
 * dia, então a janela é expandida ao salvar ({@link expandRows}) e reagrupada ao carregar ({@link groupRegras}).
 * DATE vale para uma data específica ou um range (date..dateTo inclusive).
 */
export interface RuleRow {
  kind: "WEEKLY" | "DATE";
  /** Dias da semana (0 = domingo … 6 = sábado), ordenados e sem repetição. Só WEEKLY. */
  weekdays: number[];
  date: string;
  /** Fim do range de datas (inclusive). Vazio = dia único. Só DATE. */
  dateTo: string;
  startTime: string;
  endTime: string;
  /** Obrigatório (5..720): o intervalo vive só na janela. */
  slotIntervalMinutes: string;
  slotCapacity: string;
  dailyCapacity: string;
}

/** Intervalo sugerido numa janela nova. */
export const DEFAULT_SLOT_INTERVAL = 15;
/** Seg–Sex: dias sugeridos numa janela semanal nova. */
export const DEFAULT_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5];

const numToStr = (n: number | null | undefined) => (n == null ? "" : String(n));

export const emptyRuleRow = (kind: RuleRow["kind"] = "WEEKLY", weekdays: readonly number[] = DEFAULT_WEEKDAYS): RuleRow => ({
  kind, weekdays: kind === "WEEKLY" ? [...weekdays] : [], date: "", dateTo: "", startTime: "08:00", endTime: "12:00",
  slotIntervalMinutes: String(DEFAULT_SLOT_INTERVAL), slotCapacity: "", dailyCapacity: "",
});

/** Chave de agrupamento: regras semanais com tudo igual (exceto o dia) viram uma só janela. */
const groupKey = (r: AgendaRegra) =>
  [r.startTime, r.endTime, r.slotIntervalMinutes, r.slotCapacity ?? "", r.dailyCapacity ?? ""].join("|");

/**
 * Regras do back (1 por dia) -> janelas do editor. Regras WEEKLY com mesmo início/fim/intervalo/vagas viram uma
 * janela com vários dias (na ordem da 1ª ocorrência); regras DATE continuam uma janela por data.
 */
export function groupRegras(regras: readonly AgendaRegra[]): RuleRow[] {
  const rows: RuleRow[] = [];
  const weeklyByKey = new Map<string, RuleRow>();
  for (const r of regras) {
    const base = {
      startTime: r.startTime,
      endTime: r.endTime,
      slotIntervalMinutes: numToStr(r.slotIntervalMinutes),
      slotCapacity: numToStr(r.slotCapacity),
      dailyCapacity: numToStr(r.dailyCapacity),
    };
    if (r.kind === "DATE") {
      rows.push({ kind: "DATE", weekdays: [], date: r.date ?? "", dateTo: "", ...base });
      continue;
    }
    const day = r.weekday ?? 1;
    const key = groupKey(r);
    const existing = weeklyByKey.get(key);
    if (existing) {
      if (!existing.weekdays.includes(day)) existing.weekdays = [...existing.weekdays, day].sort((a, b) => a - b);
    } else {
      const row: RuleRow = { kind: "WEEKLY", weekdays: [day], date: "", dateTo: "", ...base };
      weeklyByKey.set(key, row);
      rows.push(row);
    }
  }
  return rows;
}

/** Datas no range [from, to] inclusive, formato YYYY-MM-DD. */
function dateRange(from: string, to: string): string[] {
  const dates: string[] = [];
  const end = to && to >= from ? to : from;
  const cur = new Date(`${from}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  while (cur <= last) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

/** Dias que a janela cobre, como chaves comparáveis ("W1" = segunda; "D2026-11-02" = a data). */
const dayKeys = (r: RuleRow): string[] => {
  if (r.kind === "WEEKLY") return r.weekdays.map((d) => `W${d}`);
  if (!r.date) return [];
  return dateRange(r.date, r.dateTo || r.date).map((d) => `D${d}`);
};

/** Quantas regras (1 por dia) as janelas geram: é o que conta no teto de LIMITS.agendaRulesMax. */
export const expandedCount = (rows: readonly RuleRow[]): number =>
  rows.reduce((n, r) => n + (r.kind === "WEEKLY" ? r.weekdays.length : dayKeys(r).length || 1), 0);

const validRange = (r: { startTime: string; endTime: string }) =>
  TIME_RE.test(r.startTime) && TIME_RE.test(r.endTime) && r.startTime < r.endTime;

/**
 * Índices de janelas que se sobrepõem a outra em algum DIA expandido (mesma regra do back: mesmo dia e
 * horários que se cruzam; semanal nunca colide com data específica).
 */
export function findOverlaps(rows: RuleRow[]): Set<number> {
  const out = new Set<number>();
  rows.forEach((r, i) => {
    for (let j = 0; j < i; j++) {
      const o = rows[j];
      if (!validRange(r) || !validRange(o) || !(r.startTime < o.endTime && o.startTime < r.endTime)) continue;
      const days = new Set(dayKeys(o));
      if (dayKeys(r).some((d) => days.has(d))) {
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
  if (r.kind === "WEEKLY" && r.weekdays.length === 0) e.weekdays = "Marque ao menos um dia";
  if (r.kind === "DATE" && !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) e.date = "Informe a data";
  if (r.kind === "DATE" && r.dateTo && !/^\d{4}-\d{2}-\d{2}$/.test(r.dateTo)) e.dateTo = "Data inválida";
  if (r.kind === "DATE" && r.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.dateTo < r.date) e.dateTo = "O fim deve ser igual ou posterior ao início";
  if (!TIME_RE.test(r.startTime)) e.startTime = "Horário inválido";
  if (!TIME_RE.test(r.endTime)) e.endTime = "Horário inválido";
  else if (TIME_RE.test(r.startTime) && r.startTime >= r.endTime) e.endTime = "O fim deve ser depois do início";
  const interval = toIntOrNull(r.slotIntervalMinutes);
  if (interval === null) e.slotIntervalMinutes = "Informe o intervalo";
  else if (!Number.isInteger(interval) || interval < LIMITS.slotIntervalMinutes.min || interval > LIMITS.slotIntervalMinutes.max) {
    e.slotIntervalMinutes = `Entre ${LIMITS.slotIntervalMinutes.min} e ${LIMITS.slotIntervalMinutes.max}`;
  }
  const cap = toIntOrNull(r.slotCapacity);
  if (cap !== null && !isPositiveInt(cap)) e.slotCapacity = "Inteiro ≥ 1";
  return e;
}

/** Janela -> regras do back: uma por dia da semana (ordenadas) ou uma por data no range. */
export function rowToRegraInputs(r: RuleRow): AgendaRegraInput[] {
  const common = {
    startTime: r.startTime,
    endTime: r.endTime,
    slotIntervalMinutes: Number(r.slotIntervalMinutes),
    slotCapacity: toIntOrNull(r.slotCapacity),
    dailyCapacity: toIntOrNull(r.dailyCapacity),
  };
  if (r.kind === "WEEKLY") {
    return [...new Set(r.weekdays)].sort((a, b) => a - b).map((weekday) => ({ kind: "WEEKLY" as const, weekday, ...common }));
  }
  const dates = r.date ? dateRange(r.date, r.dateTo || r.date) : [r.date];
  return dates.map((date) => ({ kind: "DATE" as const, date, ...common }));
}

/** Todas as janelas expandidas para o corpo do PUT /regras. */
export const expandRows = (rows: readonly RuleRow[]): AgendaRegraInput[] => rows.flatMap(rowToRegraInputs);

/** Rótulo da janela para leitores de tela. */
export const ruleRowLabel = (r: RuleRow): string => {
  if (r.kind === "WEEKLY") return `semanal de ${r.weekdays.length ? r.weekdays.map((d) => WEEKDAYS_LONG[d]).join(", ") : "nenhum dia"}`;
  if (r.dateTo && r.dateTo !== r.date) return `de ${r.date || "sem data"} até ${r.dateTo}`;
  return `da data ${r.date || "sem data"}`;
};

// ─── Bloqueios ──────────────────────────────────────────────────────────────

export interface BlockRow {
  /** Primeiro dia do bloqueio (AAAA-MM-DD). */
  date: string;
  /** Último dia, inclusive. Vazio (ou igual a `date`) = bloqueio de um dia só. */
  endDate?: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  reason: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
/** Converte AAAA-MM-DD em dia absoluto (UTC), sem sofrer com horário de verão. */
const dayNumber = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const dayToIso = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** Quantos dias o bloqueio cobre (1 quando não há `endDate`); 0 se as datas forem inválidas. */
export function blockRowDays(b: BlockRow): number {
  if (!DATE_RE.test(b.date)) return 0;
  if (!b.endDate) return 1;
  if (!DATE_RE.test(b.endDate)) return 0;
  const span = dayNumber(b.endDate) - dayNumber(b.date) + 1;
  return span >= 1 ? span : 0;
}

export const bloqueioToRow = (b: Bloqueio): BlockRow => ({
  date: b.date,
  endDate: "",
  allDay: b.startTime == null,
  startTime: b.startTime ?? "",
  endTime: b.endTime ?? "",
  reason: b.reason ?? "",
});

/**
 * Reagrupa bloqueios de dias consecutivos com o mesmo horário e motivo em uma linha com intervalo.
 * A API guarda um bloqueio por dia; isto só devolve ao usuário o que ele cadastrou como "de … até …".
 */
export function bloqueiosToRows(bloqueios: Bloqueio[]): BlockRow[] {
  const sorted = [...bloqueios].sort((a, b) =>
    a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const rows: BlockRow[] = [];
  for (const b of sorted) {
    const row = bloqueioToRow(b);
    const last = rows[rows.length - 1];
    const lastEnd = last ? last.endDate || last.date : "";
    const continues = !!last
      && dayNumber(b.date) === dayNumber(lastEnd) + 1
      && last.allDay === row.allDay && last.startTime === row.startTime
      && last.endTime === row.endTime && last.reason === row.reason;
    if (continues) last.endDate = b.date;
    else rows.push(row);
  }
  return rows;
}

/** Quantos bloqueios de um dia serão enviados à API para estas linhas. */
export const countBloqueios = (rows: BlockRow[]): number => rows.reduce((n, r) => n + blockRowDays(r), 0);

export function validateBlockRow(b: BlockRow): Partial<Record<keyof BlockRow, string>> {
  const e: Partial<Record<keyof BlockRow, string>> = {};
  if (!DATE_RE.test(b.date)) e.date = "Informe a data";
  if (b.endDate) {
    if (!DATE_RE.test(b.endDate)) e.endDate = "Data final inválida";
    else if (DATE_RE.test(b.date) && b.endDate < b.date) e.endDate = "A data final deve ser igual ou depois da inicial";
    else if (blockRowDays(b) > LIMITS.bloqueiosMax) e.endDate = `O intervalo pode ter no máximo ${LIMITS.bloqueiosMax} dias`;
  }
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

/** Expande cada linha (inclusive intervalos "de … até …") em um bloqueio por dia, que é o que a API guarda. */
export function rowsToBloqueioInputs(rows: BlockRow[]): BloqueioInput[] {
  return rows.flatMap((b) => {
    const days = blockRowDays(b);
    const first = dayNumber(b.date);
    return Array.from({ length: days }, (_, i) => rowToBloqueioInput({ ...b, date: dayToIso(first + i) }));
  });
}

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
  /** O que fazer quando a regra é atendida: recusar o agendamento (padrão) ou apenas gerar alerta. */
  action: RuleAction;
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
    return [{
      uid: nextUid("r"), questionUid: p.uid, operator: r.operator, description: r.description ?? "",
      action: r.action ?? DEFAULT_RULE_ACTION, ...valueToDraft(r.value, p.type),
    }];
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
      return [{
        perguntaKey: q.key, operator: r.operator, value: parsed.value, description: r.description.trim() || null,
        // Só ALERT vai no corpo: omitir mantém o contrato anterior para as regras de inelegibilidade.
        ...(r.action === "ALERT" ? { action: "ALERT" as const } : {}),
      }];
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
  slotCapacity: string;
  dailyCapacity: string;
  minAdvanceMinutes: string;
  maxAdvanceDays: string;
  instructions: string;
  requiredFields: Record<ConfigurableDonorField, FieldChoice>;
  minAge: string;
  maxAge: string;
  acceptsMinors: boolean;
  donorEmailMode: DonorEmailMode;
  confirmationMode: ConfirmationMode;
  /** Textos de e-mail personalizados ("" = texto padrão do sistema). */
  confirmRequestSubject: string;
  confirmRequestBody: string;
  confirmedSubject: string;
  confirmedBody: string;
}

/** Campos de texto de e-mail, com o e-mail a que pertencem e se são assunto ou corpo. */
export const EMAIL_TEXT_FIELDS = {
  confirmRequestSubject: { kind: "confirmRequest", part: "subject" },
  confirmRequestBody: { kind: "confirmRequest", part: "body" },
  confirmedSubject: { kind: "confirmed", part: "subject" },
  confirmedBody: { kind: "confirmed", part: "body" },
} as const satisfies Record<string, { kind: EmailTemplateKind; part: "subject" | "body" }>;
export type EmailTextField = keyof typeof EMAIL_TEXT_FIELDS;

/** Quais e-mails a política efetiva envia: A (pedido de confirmação) só com EMAIL_CONFIRM; B (confirmado) se o e-mail é coletado. */
export const emailTemplatesShown = (f: Pick<FormState, "donorEmailMode" | "confirmationMode">) => {
  const p = effectivePolicy(f);
  return { confirmRequest: p.confirmationMode === "EMAIL_CONFIRM", confirmed: p.donorEmailMode !== "OFF" };
};

export const agePolicyOf = (f: FormState): AgePolicy => ({
  minAge: toIntOrNull(f.minAge),
  maxAge: toIntOrNull(f.maxAge),
  acceptsMinors: f.acceptsMinors,
});

const isAge = (v: number | null) => v === null || (Number.isInteger(v) && v >= LIMITS.age.min && v <= LIMITS.age.max);

/** Por que a data de nascimento fica travada em "Obrigatório" (idade conferida no dia do horário). */
export const BIRTH_DATE_LOCK_TEXT = "Sempre obrigatória enquanto houver idade mínima, idade máxima ou aceite de menores: a idade é conferida no dia do horário.";

/** Sugestão de uma agenda/campanha nova: só o telefone é pedido. */
export const DEFAULT_REQUIRED_CHOICES: Readonly<Record<ConfigurableDonorField, FieldChoice>> = { phone: "REQUIRED", cpf: "OFF", birthDate: "OFF" };

/** `requiredFields` (campo ausente = não pedido) -> escolha completa por campo do formulário. */
export const choicesOf = (rf: RequiredFields | null | undefined): Record<ConfigurableDonorField, FieldChoice> => {
  const pick = (field: ConfigurableDonorField): FieldChoice => {
    const mode = rf?.[field];
    return mode === "REQUIRED" || mode === "OPTIONAL" ? mode : "OFF";
  };
  return { phone: pick("phone"), cpf: pick("cpf"), birthDate: pick("birthDate") };
};

/**
 * Escolha EFETIVA de um campo (a que o back grava): com política de idade a data de nascimento é obrigatória; sem
 * e-mail obrigatório, o CPF também. Fonte única da agenda e da campanha (que sempre pede e-mail).
 */
export const effectiveFieldChoice = (
  choices: Readonly<Record<ConfigurableDonorField, FieldChoice>>, field: ConfigurableDonorField, policy: AgePolicy, donorEmailMode: DonorEmailMode,
): FieldChoice => {
  if (field === "birthDate" && hasAgePolicy(policy)) return "REQUIRED";
  if (field === "cpf" && cpfRequiredByEmailMode(donorEmailMode)) return "REQUIRED";
  return choices[field];
};

/** Corpo `requiredFields` a partir das escolhas efetivas: "não pedir" vira chave ausente; ordem de CONFIGURABLE_DONOR_FIELDS. */
export const askedFieldsOf = (choice: (field: ConfigurableDonorField) => FieldChoice): RequiredFields =>
  Object.fromEntries(CONFIGURABLE_DONOR_FIELDS.map((k) => [k, choice(k)] as const).filter(([, v]) => v !== "OFF")) as RequiredFields;

/**
 * Agenda -> formulário. `prefill` só vale numa agenda NOVA (a === null): valores iniciais sugeridos (ex.: pela campanha);
 * a agenda existente sempre vence.
 */
export const toForm = (a: Agenda | null, defaultUnitId?: number, prefill?: Partial<FormState>): FormState => ({
  name: a?.name ?? "",
  slug: a?.slug ?? "",
  description: a?.description ?? "",
  unitId: a ? String(a.unitId) : defaultUnitId ? String(defaultUnitId) : "",
  serviceId: a ? String(a.serviceId) : "",
  status: a?.status ?? "DRAFT",
  timezone: a?.timezone ?? "America/Sao_Paulo",
  slotCapacity: String(a?.slotCapacity ?? 1),
  dailyCapacity: a?.dailyCapacity != null ? String(a.dailyCapacity) : "",
  minAdvanceMinutes: String(a?.minAdvanceMinutes ?? 60),
  maxAdvanceDays: String(a?.maxAdvanceDays ?? 30),
  instructions: a?.instructions ?? "",
  // Em agenda existente, campo ausente = não pedido; numa nova, sugere só o telefone.
  requiredFields: a ? choicesOf(a.requiredFields) : { ...DEFAULT_REQUIRED_CHOICES },
  minAge: a?.minAge != null ? String(a.minAge) : "",
  maxAge: a?.maxAge != null ? String(a.maxAge) : "",
  acceptsMinors: a?.acceptsMinors ?? false,
  donorEmailMode: a?.donorEmailMode ?? "REQUIRED",
  confirmationMode: a?.confirmationMode ?? "EMAIL_CONFIRM",
  confirmRequestSubject: a?.confirmRequestSubject ?? "",
  confirmRequestBody: a?.confirmRequestBody ?? "",
  confirmedSubject: a?.confirmedSubject ?? "",
  confirmedBody: a?.confirmedBody ?? "",
  ...(a ? {} : prefill),
});

/**
 * Política de e-mail efetiva: sem e-mail obrigatório não há o que confirmar por e-mail (vira NOTIFY_ONLY), como o
 * back normaliza. O formulário mostra e envia o mesmo.
 */
export const effectivePolicy = (f: Pick<FormState, "donorEmailMode" | "confirmationMode">): DeliveryPolicy => ({
  donorEmailMode: f.donorEmailMode,
  confirmationMode: f.donorEmailMode === "REQUIRED" ? f.confirmationMode : "NOTIFY_ONLY",
});

/**
 * Com política de idade o back grava a data de nascimento como REQUIRED; sem e-mail obrigatório, o CPF também.
 * O form mostra e envia o mesmo.
 */
export const effectiveChoice = (f: FormState, field: ConfigurableDonorField): FieldChoice =>
  effectiveFieldChoice(f.requiredFields, field, agePolicyOf(f), f.donorEmailMode);

/** Limite de caracteres do campo (o corpo do pedido de confirmação é menor que os demais). */
export const emailTextMax = (field: EmailTextField): number =>
  EMAIL_TEXT_FIELDS[field].part === "subject" ? EMAIL_TEMPLATE_LIMITS.subjectMax
    : field === "confirmRequestBody" ? EMAIL_TEMPLATE_LIMITS.confirmRequestBodyMax : EMAIL_TEMPLATE_LIMITS.bodyMax;

/** Variáveis permitidas no campo (o assunto não tem {link}). */
export const emailTextVars = (field: EmailTextField): readonly string[] => {
  const { kind, part } = EMAIL_TEXT_FIELDS[field];
  return EMAIL_TEMPLATE_VARS[kind][part];
};

// eslint-disable-next-line no-control-regex -- detectar controles (quebra de linha) no assunto é justamente o objetivo
const SUBJECT_CONTROL_RE = /[\x00-\x1f\x7f-\x9f\u2028\u2029]/;

/**
 * Erros dos textos de e-mail só dos e-mails que a política efetiva envia: tamanho, caracteres ocultos (bidi/largura
 * zero), URL literal e variáveis fora da lista do campo. Um erro por campo (o primeiro encontrado).
 */
export function emailTemplateErrors(f: FormState): Record<string, string> {
  const e: Record<string, string> = {};
  const shown = emailTemplatesShown(f);
  for (const [field, { kind, part }] of Object.entries(EMAIL_TEXT_FIELDS) as [EmailTextField, (typeof EMAIL_TEXT_FIELDS)[EmailTextField]][]) {
    if (!shown[kind]) continue;
    const text = f[field].trim();
    const max = emailTextMax(field);
    const allowed = emailTextVars(field);
    const unknown = unknownVars(text, allowed);
    if (text.length > max) e[field] = `Até ${max} caracteres`;
    else if (part === "subject" && SUBJECT_CONTROL_RE.test(text)) e[field] = "O assunto não pode ter quebra de linha nem caracteres de controle";
    else if (EMAIL_HIDDEN_CHARS_RE.test(text)) e[field] = "Remova os caracteres invisíveis ou de direção de texto (cole o texto como texto simples)";
    else if (EMAIL_LITERAL_URL_RE.test(text)) {
      e[field] = `Não escreva endereços (http://, https://, www., mailto:, tel:) no texto${part === "body" ? "; use {link} para o link do sistema" : ""}`;
    } else if (unknown.length > 0) {
      e[field] = `Variável não permitida neste campo: ${unknown.join(", ")}. Permitidas: ${allowed.map((v) => `{${v}}`).join(", ")}`;
    }
  }
  return e;
}

/** Validação local (espelha o zod do back nos pontos que o usuário mais erra). Chaves = caminhos do back. */
export function validateAgendaForm(f: FormState): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = "Informe o nome (mín. 2 caracteres)";
  if (f.slug.length < 2 || !SLUG_RE.test(f.slug)) e.slug = "Use letras minúsculas, números e hífens";
  if (!f.unitId) e.unitId = "Selecione a unidade";
  if (!f.serviceId) e.serviceId = "Selecione o serviço";
  if (!isPositiveInt(toIntOrNull(f.slotCapacity))) e.slotCapacity = "Inteiro maior ou igual a 1";
  const minAdv = toIntOrNull(f.minAdvanceMinutes);
  if (minAdv === null || !Number.isInteger(minAdv) || minAdv < 0 || minAdv > LIMITS.minAdvanceMinutesMax) e.minAdvanceMinutes = "Entre 0 e 86400 minutos";
  const maxAdv = toIntOrNull(f.maxAdvanceDays);
  if (maxAdv === null || !Number.isInteger(maxAdv) || maxAdv < LIMITS.maxAdvanceDays.min || maxAdv > LIMITS.maxAdvanceDays.max) {
    e.maxAdvanceDays = `Entre ${LIMITS.maxAdvanceDays.min} e ${LIMITS.maxAdvanceDays.max} dias`;
  }
  if (!f.timezone.trim()) e.timezone = "Informe o fuso horário";
  const policy = agePolicyOf(f);
  const ageMsg = `Entre ${LIMITS.age.min} e ${LIMITS.age.max} anos (ou vazio)`;
  if (!isAge(policy.minAge)) e.minAge = ageMsg;
  if (!isAge(policy.maxAge)) e.maxAge = ageMsg;
  else if (isAge(policy.minAge) && policy.minAge !== null && policy.maxAge !== null && policy.minAge > policy.maxAge) {
    e.maxAge = "Idade mínima deve ser menor ou igual à máxima";
  }
  // Política de e-mail: confirmar por e-mail só com e-mail obrigatório (a UI força; isto acusa estado inconsistente).
  // O CPF é conferido já na forma efetiva (a UI o força obrigatório sem e-mail obrigatório).
  Object.assign(e, deliveryPolicyErrors(f, effectiveChoice(f, "cpf")));
  Object.assign(e, emailTemplateErrors(f));
  return e;
}

/**
 * Mensagem clara para erros de consentimento do back (a agenda não guarda mais os textos: é o global). Cobre as
 * recusas de ativação/publicação (400 com `fields.privacyNotice|healthConsentText|guardianConsentText`), o
 * CONSENT_OUTDATED do agendamento e os códigos do PUT global. Devolve null se o erro não for de consentimento.
 */
export function consentErrorMessage(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === "CONSENT_OUTDATED") return "O texto de consentimento foi atualizado por um administrador depois que esta tela foi aberta. Recarregue para ver a versão vigente e tente de novo.";
  if (e.code === "CONSENT_CONFIG_CONFLICT") return "O consentimento foi alterado por outra pessoa. Recarregue para ver a versão vigente; o seu rascunho local é mantido.";
  if (e.code === "OPERATOR_NOT_IDENTIFIED") {
    return "Não foi possível identificar o operador desta ação. Saia e entre novamente no sistema; se persistir, procure o administrador.";
  }
  if (e.code === "CONSENT_MIGRATION_PENDING") {
    return "O consentimento global ainda está sendo migrado. Aguarde alguns minutos e tente de novo; se persistir, procure o administrador.";
  }
  const fields = apiFields(e);
  const details = CONSENT_FIELDS.map((k) => fields[k]).filter(Boolean);
  if (e.code === "CONSENT_REQUIRED_BY_ACTIVE_AGENDAS" || details.length > 0) {
    return `${details.length ? details.join(". ") : e.message}. Configure o consentimento global em Admin > Configurações (somente administrador).`;
  }
  return null;
}

/** Rota (HashRouter) da aba Configurações do Admin, onde fica o consentimento global. */
export const ADMIN_CONSENT_HREF = "#/admin/configuracoes";

export const toPayload = (f: FormState): AgendaInput => ({
  name: f.name.trim(),
  slug: f.slug,
  description: f.description.trim() || null,
  unitId: Number(f.unitId),
  serviceId: Number(f.serviceId),
  status: f.status,
  timezone: f.timezone.trim(),
  slotCapacity: Number(f.slotCapacity),
  dailyCapacity: toIntOrNull(f.dailyCapacity),
  minAdvanceMinutes: Number(f.minAdvanceMinutes),
  maxAdvanceDays: Number(f.maxAdvanceDays),
  instructions: f.instructions.trim() || null,
  requiredFields: askedFieldsOf((k) => effectiveChoice(f, k)),
  minAge: toIntOrNull(f.minAge),
  maxAge: toIntOrNull(f.maxAge),
  acceptsMinors: f.acceptsMinors,
  ...effectivePolicy(f),
  // E-mail que a política não envia não carrega texto (o formulário o oculta e não o valida): vai null.
  ...(Object.fromEntries(
    (Object.entries(EMAIL_TEXT_FIELDS) as [EmailTextField, (typeof EMAIL_TEXT_FIELDS)[EmailTextField]][])
      .map(([field, { kind }]) => [field, emailTemplatesShown(f)[kind] ? f[field].trim() || null : null]),
  ) as Pick<AgendaInput, EmailTextField>),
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
  "name", "slug", "unitId", "serviceId", "status", "description", "instructions", "slotCapacity",
  "minAdvanceMinutes", "maxAdvanceDays", "timezone", "minAge", "maxAge", "acceptsMinors",
  "donorEmailMode", "confirmationMode", "confirmRequestSubject", "confirmRequestBody", "confirmedSubject", "confirmedBody",
  "requiredFields.phone", "requiredFields.cpf", "requiredFields.birthDate",
];
export const fieldId = (path: string) => `agenda-${path.replace(/\./g, "-")}`;

/** Campos de {@link FormState} que cada etapa (índice) do wizard edita; as etapas só de editor (2, 3, 5) não têm campos. */
export const WIZARD_STEP_FIELDS: Record<number, readonly string[]> = {
  0: ["name", "slug", "unitId", "serviceId", "timezone", "description", "instructions"],
  1: ["slotCapacity", "minAdvanceMinutes", "maxAdvanceDays"],
  4: ["minAge", "maxAge", "acceptsMinors", "donorEmailMode", "confirmationMode", "confirmRequestSubject", "confirmRequestBody", "confirmedSubject", "confirmedBody", "requiredFields.phone", "requiredFields.cpf", "requiredFields.birthDate"],
  6: ["status"],
};

/** Etapa (índice) que edita o campo, ou undefined se o campo não pertence a nenhuma. */
export function stepOfField(path: string): number | undefined {
  const entry = Object.entries(WIZARD_STEP_FIELDS).find(([, fields]) => fields.includes(path));
  return entry ? Number(entry[0]) : undefined;
}

/** Remove dos erros os campos alterados (e os dependentes: CPF segue o modo de e-mail; "requiredFields" limpa cada campo). */
export function clearedFieldErrors(prev: Record<string, string>, changes: Partial<FormState>): Record<string, string> {
  const next = { ...prev };
  for (const k of Object.keys(changes)) {
    delete next[k];
    if (k === "donorEmailMode") delete next["requiredFields.cpf"];
    if (k === "requiredFields") for (const f of CONFIGURABLE_DONOR_FIELDS) delete next[`requiredFields.${f}`];
  }
  return next;
}

/** Erro de gravação da agenda: recusa de consentimento, ou campos (conhecidos do formulário / desconhecidos). */
export interface ServerErrorSplit {
  consentMessage: string | null;
  /** Erros por campo que o formulário sabe exibir. */
  known: Record<string, string>;
  /** Mensagens de campos que o formulário não conhece (vão ao resumo). */
  unknown: string[];
}

export function splitServerError(err: unknown): ServerErrorSplit {
  const consentMessage = consentErrorMessage(err);
  if (consentMessage) return { consentMessage, known: {}, unknown: [] };
  const fields = Object.entries(apiFields(err));
  return {
    consentMessage: null,
    known: Object.fromEntries(fields.filter(([k]) => stepOfField(k) !== undefined)),
    unknown: fields.filter(([k]) => stepOfField(k) === undefined).map(([, v]) => v),
  };
}

/** Aviso pós-salvar quando a política de e-mail mudou: pedidos pendentes seguem pela política antiga. Null = nada a avisar. */
export function policyChangeNotice(saved: Agenda): { title: string; description: string } | null {
  const pending = saved.deliveryPolicyChange?.pendingConfirmations ?? 0;
  if (pending <= 0) return null;
  return {
    title: "Política de e-mail alterada",
    description: `${pending} ${pending === 1 ? "pedido pendente continua valendo" : "pedidos pendentes continuam valendo"}; a mudança vale para os novos agendamentos.`,
  };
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
  TICKET_SERVICE_UNAVAILABLE: "Não foi possível emitir a senha: o serviço desta agenda está inativo ou não existe. O check-in não foi registrado. Peça à gestão para verificar o serviço da agenda.",
  INVALID_TRANSITION: "Este agendamento não aceita essa ação agora (ainda não foi confirmado pelo doador ou já teve a presença registrada).",
};

export function attendanceErrorMessage(e: unknown, fallback?: string): string {
  const code = e instanceof ApiError ? e.code : undefined;
  return (code && ATTENDANCE_ERROR_TEXT[code]) || errorMessage(e, fallback);
}

/** Id de rota válido = inteiro positivo; senão null. */
export const parseAgendaId = (raw: string | undefined): number | null =>
  raw !== undefined && /^\d{1,9}$/.test(raw) && Number(raw) >= 1 ? Number(raw) : null;
