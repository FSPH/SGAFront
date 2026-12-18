import { z } from "zod";
import { ApiError } from "@/lib/apiClient";
import {
  NOTIF_LIMITS, TEMPLATE_VARIABLES, type CsvRejectReason, type HistoryStatus, type NotifConfig, type NotifConfigInput, type RecipientEntry,
} from "@/shared/notificacoesInternas";

export const msToSeconds = (ms: number): number => Math.round(ms / 100) / 10;
export const secondsToMs = (s: number): number => Math.round(s * 1000);

/** Rascunho do formulário "Geral": campos numéricos como texto (digitação livre), tempos em SEGUNDOS. */
export interface ConfigDraft {
  enabled: boolean;
  delayMinS: string;
  delayMaxS: string;
  batchSize: string;
  maxPerHour: string;
  windowStart: string;
  windowEnd: string;
  timezone: string;
  subject: string;
  body: string;
}
export type ConfigErrors = Partial<Record<keyof ConfigDraft, string>>;

export const toDraft = (c: NotifConfig): ConfigDraft => ({
  enabled: c.enabled,
  delayMinS: String(msToSeconds(c.delayMinMs)),
  delayMaxS: String(msToSeconds(c.delayMaxMs)),
  batchSize: String(c.batchSize),
  maxPerHour: String(c.maxPerHour),
  windowStart: c.windowStart,
  windowEnd: c.windowEnd,
  timezone: c.timezone,
  subject: c.subject,
  body: c.body,
});

const num = (raw: string) => (raw.trim() === "" ? Number.NaN : Number(raw.replace(",", ".")));
const maxS = NOTIF_LIMITS.delayMaxMs / 1000;

const seconds = z.number({ invalid_type_error: "Informe um número." }).min(0, "Mínimo 0 segundo.").max(maxS, `Máximo ${maxS} segundos.`);
const intIn = (min: number, max: number) =>
  z.number({ invalid_type_error: "Informe um número." }).int("Use um número inteiro.").min(min, `Mínimo ${min}.`).max(max, `Máximo ${max}.`);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use o formato HH:MM.");

const DraftSchema = z.object({
  delayMinS: seconds,
  delayMaxS: seconds,
  batchSize: intIn(NOTIF_LIMITS.batchSize.min, NOTIF_LIMITS.batchSize.max),
  maxPerHour: intIn(NOTIF_LIMITS.maxPerHour.min, NOTIF_LIMITS.maxPerHour.max),
  windowStart: hhmm,
  windowEnd: hhmm,
  timezone: z.string().trim().min(1, "Informe o fuso horário."),
  subject: z.string().trim().min(NOTIF_LIMITS.subject.min, `Mínimo ${NOTIF_LIMITS.subject.min} caracteres.`).max(NOTIF_LIMITS.subject.max, `Máximo ${NOTIF_LIMITS.subject.max} caracteres.`),
  body: z.string().trim().min(NOTIF_LIMITS.body.min, `Mínimo ${NOTIF_LIMITS.body.min} caracteres.`).max(NOTIF_LIMITS.body.max, `Máximo ${NOTIF_LIMITS.body.max} caracteres.`),
});

/** Variáveis `{{x}}` do texto que não existem na lista permitida. */
export function unknownVariables(text: string): string[] {
  const known = new Set<string>(TEMPLATE_VARIABLES.map((v) => v.key));
  const found = [...text.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((m) => m[1]);
  return [...new Set(found.filter((k) => !known.has(k)))];
}

export function validateDraft(d: ConfigDraft): ConfigErrors {
  const errors: ConfigErrors = {};
  const parsed = DraftSchema.safeParse({
    delayMinS: num(d.delayMinS), delayMaxS: num(d.delayMaxS), batchSize: num(d.batchSize), maxPerHour: num(d.maxPerHour),
    windowStart: d.windowStart, windowEnd: d.windowEnd, timezone: d.timezone, subject: d.subject, body: d.body,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof ConfigDraft;
      if (!errors[key]) errors[key] = issue.message;
    }
  }
  if (!errors.delayMinS && !errors.delayMaxS && num(d.delayMinS) > num(d.delayMaxS)) {
    errors.delayMinS = "A espera mínima não pode ser maior que a máxima.";
  }
  for (const field of ["subject", "body"] as const) {
    const unknown = unknownVariables(d[field]);
    if (!errors[field] && unknown.length > 0) errors[field] = `Variável desconhecida: ${unknown.map((u) => `{{${u}}}`).join(", ")}.`;
  }
  return errors;
}

/** Rascunho validado -> corpo do PUT (segundos viram ms). */
export const toInput = (d: ConfigDraft): NotifConfigInput => ({
  enabled: d.enabled,
  delayMinMs: secondsToMs(num(d.delayMinS)),
  delayMaxMs: secondsToMs(num(d.delayMaxS)),
  batchSize: num(d.batchSize),
  maxPerHour: num(d.maxPerHour),
  windowStart: d.windowStart,
  windowEnd: d.windowEnd,
  timezone: d.timezone.trim(),
  subject: d.subject.trim(),
  body: d.body.trim(),
});

/** Erros por campo do back (nomes da API) -> campos do rascunho. */
const FIELD_ALIASES: Record<string, keyof ConfigDraft> = { delayMinMs: "delayMinS", delayMaxMs: "delayMaxS" };
export function mapApiFields(fields: Record<string, string> | undefined): ConfigErrors {
  const out: ConfigErrors = {};
  for (const [k, v] of Object.entries(fields ?? {})) out[FIELD_ALIASES[k] ?? (k as keyof ConfigDraft)] = v;
  return out;
}

/** Preenche o template com dados fictícios (variáveis desconhecidas ficam como estão). */
export function renderPreview(template: string): string {
  const samples = new Map<string, string>(TEMPLATE_VARIABLES.map((v) => [v.key, v.sample]));
  return template.replace(/\{\{\s*([^{}]*?)\s*\}\}/g, (m, key: string) => samples.get(key) ?? m);
}

/** Insere `text` na posição do cursor (ou substitui a seleção) e devolve o novo valor e a posição do cursor. */
export function insertAtCursor(value: string, start: number, end: number, text: string): { value: string; cursor: number } {
  return { value: value.slice(0, start) + text + value.slice(end), cursor: start + text.length };
}

const EMAIL_LIKE = /^[^\s@<>,;]+@[^\s@<>,;]+$/;

/**
 * Destinatários digitados, um por linha ou separados por vírgula/ponto e vírgula. Cada pedaço com "@" é um e-mail; o que não
 * tem "@" é o nome da pessoa (do e-mail anterior; se vier antes, do próximo). Também aceita "Nome <email>".
 * Ex.: "ana@x.org, Ana Souza" · "Bruno <bruno@x.org>" · "a@x.org, b@x.org" (sem nomes).
 */
export function parseRecipientEntries(raw: string): RecipientEntry[] {
  const out: RecipientEntry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const first = out.length; // só anexa nome a e-mails desta mesma linha
    let pendingName: string | undefined;
    for (const part of line.split(/[;,\t]/).map((p) => p.trim()).filter(Boolean)) {
      const angle = /^(.*?)<\s*([^<>\s]+)\s*>$/.exec(part);
      if (angle) { out.push({ email: angle[2], ...(angle[1].trim() ? { nome: angle[1].trim() } : {}) }); pendingName = undefined; continue; }
      const pieces = part.split(/\s+/);
      if (pieces.every((p) => EMAIL_LIKE.test(p))) {
        for (const email of pieces) { out.push({ email, ...(pendingName ? { nome: pendingName } : {}) }); pendingName = undefined; }
      } else if (out.length > first && !out[out.length - 1].nome) {
        out[out.length - 1].nome = part;
      } else {
        pendingName = part;
      }
    }
  }
  return out;
}

export const CSV_REASON_TEXT: Record<CsvRejectReason, string> = {
  INVALID_EMAIL: "E-mail inválido",
  TOO_MANY_ROWS: "Excede o limite de linhas",
};

export const STATUS_LABEL: Record<HistoryStatus, string> = {
  PENDING: "Pendente", SENDING: "Enviando", SENT: "Enviado", FAILED: "Falhou",
};

export const SOURCE_LABEL: Record<string, string> = {
  MANUAL: "Manual", USER: "Usuários do sistema", CSV: "CSV",
};
export const sourceLabel = (s: string): string => SOURCE_LABEL[s] ?? s;

const SEND_ERRORS: Record<string, string> = {
  MAILER_DISABLED: "O sistema não tem SMTP configurado. Configure o e-mail do sistema antes de testar.",
  RATE_LIMITED: "Muitas tentativas seguidas. Aguarde um pouco e tente novamente.",
  OPERATOR_NOT_IDENTIFIED: "Não foi possível identificar o operador. Entre novamente no sistema.",
  INVALID_TRANSITION: "Este envio não pode mais ser reenviado (seu estado mudou).",
  EMAIL_CONTENT_EXPIRED: "O conteúdo deste e-mail expirou e não pode ser reenviado.",
};

/** Mensagem clara para erro de teste/importação/reenvio (503/502/429/403/409), com fallback na mensagem do back. */
export function notifErrorMessage(e: unknown, fallback = "Não foi possível concluir a operação."): string {
  if (e instanceof ApiError) {
    if (e.code === "SEND_FAILED") {
      const reason = (e.body as { reason?: unknown } | undefined)?.reason;
      return `O servidor de e-mail recusou o envio${typeof reason === "string" && reason ? ` (${reason})` : ""}. Verifique o SMTP do sistema.`;
    }
    if (e.code && SEND_ERRORS[e.code]) return SEND_ERRORS[e.code];
    if (e.status === 429) return SEND_ERRORS.RATE_LIMITED;
    if (e.status === 503) return SEND_ERRORS.MAILER_DISABLED;
    if (e.status === 502) return "Falha ao enviar pelo servidor de e-mail.";
  }
  return e instanceof Error && e.message ? e.message : fallback;
}

export const summaryText = (r: { accepted: number; duplicates: number; rejected: number }): string =>
  `${r.accepted} adicionado(s), ${r.duplicates} duplicado(s), ${r.rejected} rejeitado(s).`;

/** Tamanho do CSV acima do limite do back (200 KB)? */
export const csvTooBig = (csv: string): boolean => new Blob([csv]).size > NOTIF_LIMITS.csvBytes;
